from django.conf import settings
from django.contrib.auth.models import User
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_protect
from rest_framework import serializers
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import AuthenticationFailed, TokenError
from rest_framework_simplejwt.serializers import (
    TokenObtainPairSerializer,
    TokenRefreshSerializer,
)
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.utils import get_md5_hash_password

from .models import ActivityLog, Profile
from .throttles import AccountThrottle, SchoolThrottle


class Pair(serializers.Serializer):
    access = serializers.CharField(read_only=True)
    refresh = serializers.CharField(read_only=True)
    username = serializers.CharField(write_only=True)
    password = serializers.CharField(write_only=True)


class Renew(serializers.Serializer):
    refresh = serializers.CharField()
    access = serializers.CharField(read_only=True)


class PublicAuth(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [SchoolThrottle, AccountThrottle]

    def get_authenticate_header(self, request):
        return "Bearer"


@method_decorator(never_cache, name="dispatch")
class Tokens(PublicAuth):
    def get_serializer_class(self):
        return Pair if self.action == "login" else Renew

    action = None
    browser = False
    cookie_path = "/api/browser/"

    def get_throttles(self):
        return super().get_throttles() if self.action == "login" else []

    def post(self, request):
        if self.action == "login":
            serializer = TokenObtainPairSerializer(data=request.data)
        else:
            source = request.COOKIES if self.browser else request.data
            raw = source.get("refresh") if isinstance(source, dict) else None
            if self.action == "logout":
                if isinstance(raw, str) and raw:
                    try:
                        RefreshToken(raw).blacklist()
                    except TokenError:
                        pass
                response = Response(status=204)
                if self.browser:
                    response.delete_cookie(
                        "refresh", path=self.cookie_path, samesite="Strict"
                    )
                return response
            if not isinstance(raw, str) or not raw:
                return Response({"detail": "Refresh token kerak."}, status=401)
            try:
                incoming = RefreshToken(raw)
                account = User.objects.get(pk=incoming["user_id"], is_active=True)
                if incoming.get("hash_password") != get_md5_hash_password(
                    account.password
                ):
                    raise TokenError()
            except (TokenError, KeyError, User.DoesNotExist):
                return Response({"detail": "Sessiya tugagan."}, status=401)
            serializer = TokenRefreshSerializer(data={"refresh": raw})

        try:
            serializer.is_valid(raise_exception=True)
        except (TokenError, AuthenticationFailed, User.DoesNotExist):
            return Response(
                {"detail": "Kirish ma’lumotlari yoki token yaroqsiz."}, status=401
            )

        if self.action == "login":
            user = serializer.user
            Profile.objects.get_or_create(user=user)
            User.objects.filter(pk=user.pk).update(last_login=timezone.now())
            ActivityLog.objects.create(user=user, text="Tizimga kirish")
        tokens = serializer.validated_data
        if not self.browser:
            return Response(tokens)
        response = Response({"access": tokens["access"]})
        response.set_cookie(
            "refresh",
            tokens["refresh"],
            path=self.cookie_path,
            max_age=int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds()),
            httponly=True,
            secure=not settings.DEBUG,
            samesite="Strict",
        )
        return response


@method_decorator(csrf_protect, name="dispatch")
class BrowserTokens(Tokens):
    browser = True
