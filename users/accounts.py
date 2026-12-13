import secrets

from django.conf import settings
from django.contrib.auth.models import User
from django.db import IntegrityError, transaction
from rest_framework import filters, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.token_blacklist.models import (
    BlacklistedToken,
    OutstandingToken,
)

from . import models as m
from .permissions import Ready, Scope
from .serializers import ChangePassword, Person, check_password
from .throttles import SchoolThrottle


def revoke(user):
    for token in OutstandingToken.objects.filter(user=user):
        BlacklistedToken.objects.get_or_create(token=token)


class Me(APIView):
    permission_classes = [IsAuthenticated]
    serializer_class = Person

    def get(self, request):
        m.Profile.objects.get_or_create(user=request.user)
        return Response(
            {
                **Person(request.user).data,
                "sms_owner": request.user.username == settings.SMS_OWNER
                and (request.user.is_superuser or request.user.profile.teacher),
            }
        )

    @transaction.atomic
    def patch(self, request):
        if not Ready().has_permission(request, self):
            raise PermissionDenied()
        allowed = ["photo", "email", "phone"]
        if request.user.is_superuser or request.user.profile.teacher:
            allowed += ["first_name", "last_name"]
        data = {k: request.data[k] for k in allowed if k in request.data}
        serializer = Person(request.user, data=data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return self.get(request)


class Password(APIView):
    permission_classes = [IsAuthenticated]
    serializer_class = ChangePassword
    throttle_classes = [SchoolThrottle]

    @transaction.atomic
    def post(self, request):
        serializer = ChangePassword(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        user = User.objects.select_for_update().get(pk=request.user.pk)
        if (
            not user.check_password(data["old_password"])
            or data["old_password"] == data["new_password"]
        ):
            raise ValidationError(
                "Eski parolni tekshiring. Yangi parol boshqacha bo‘lsin."
            )
        check_password(data["new_password"], user)
        user.set_password(data["new_password"])
        user.save()
        m.Profile.objects.update_or_create(user=user, defaults={"temporary": False})
        revoke(user)
        m.ActivityLog.objects.create(user=user, text="Parol almashtirildi")
        response = Response(status=204)
        response.delete_cookie("refresh", path="/api/browser/", samesite="Strict")
        return response


class People(viewsets.ModelViewSet):
    teacher = False
    serializer_class = Person
    http_method_names = ["get", "post", "patch", "head", "options"]
    filter_backends = [filters.SearchFilter]
    search_fields = ["username", "first_name", "last_name"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return User.objects.none()
        scope = Scope(self.request.user)
        if not scope.staff or (self.teacher and not scope.admin):
            raise PermissionDenied()
        qs = (
            User.objects.filter(profile__teacher=True, is_superuser=False)
            if self.teacher
            else scope.students
        )
        return (
            qs.select_related("profile")
            .prefetch_related("enrollment_set")
            .order_by("id")
        )

    def get_serializer_context(self):
        return {
            **super().get_serializer_context(),
            "teacher": self.teacher,
            "scope": Scope(self.request.user)
            if self.request.user.is_authenticated
            else None,
        }

    @transaction.atomic
    def write(self, request, instance=None):
        scope = Scope(request.user)
        if not scope.admin and (
            self.teacher
            or instance
            or not scope.staff
            or not request.user.profile.can_add
        ):
            raise PermissionDenied()
        serializer = self.get_serializer(
            instance, data=request.data, partial=bool(instance)
        )
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        if not self.teacher and any(
            k in data.get("profile", {}) for k in ("can_add", "can_group")
        ):
            raise PermissionDenied()
        if self.teacher and "classrooms" in data:
            raise ValidationError("O‘qituvchini guruh sozlamalarida biriktiring.")
        for room in data.get("classrooms", []):
            if not scope.groups.filter(pk=room.pk).exists():
                raise PermissionDenied()
        try:
            with transaction.atomic():
                user = serializer.save()
        except IntegrityError:
            raise ValidationError("Bu login band.")
        m.ActivityLog.objects.create(
            user=request.user, text=f"Hisob saqlandi • {user.username}"
        )
        result = dict(serializer.data)
        if not instance:
            result["temporary_password"] = serializer.generated
        return Response(result, status=200 if instance else 201)

    def create(self, request):
        return self.write(request)

    def partial_update(self, request, pk=None):
        return self.write(request, self.get_object())

    @transaction.atomic
    def manage(self, request, operation):
        if not request.user.is_superuser:
            raise PermissionDenied()
        person = self.get_object()
        result = {}
        if operation == "reset":
            password = secrets.token_urlsafe(12)
            person.set_password(password)
            person.profile.temporary = True
            result["temporary_password"] = password
        else:
            person.is_active = operation == "activate"
            person.profile.archived = operation == "archive"
        if operation != "activate":
            revoke(person)
        person.save()
        person.profile.save()
        m.ActivityLog.objects.create(
            user=request.user, text=f"{person.username} • {operation}"
        )
        return Response({**Person(person).data, **result})

    @action(detail=True, methods=["post"])
    def block(self, request, pk=None):
        return self.manage(request, "block")

    @action(detail=True, methods=["post"])
    def activate(self, request, pk=None):
        return self.manage(request, "activate")

    @action(detail=True, methods=["post"])
    def archive(self, request, pk=None):
        return self.manage(request, "archive")

    @action(detail=True, methods=["post"], url_path="reset-password")
    def reset(self, request, pk=None):
        return self.manage(request, "reset")


class Teachers(People):
    teacher = True
