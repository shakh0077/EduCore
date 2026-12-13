import secrets

from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from rest_framework import serializers as s

from . import models as m
from .assets import upload
from .permissions import role


def check_password(value, user):
    try:
        validate_password(value, user)
    except ValidationError:
        raise s.ValidationError(
            "Kamida 8 belgidan iborat, login va shaxsiy ma’lumotlardan farqli murakkab parol tanlang."
        )


class Person(s.ModelSerializer):
    role = s.SerializerMethodField()
    temporary = s.BooleanField(source="profile.temporary", read_only=True)
    archived = s.BooleanField(source="profile.archived", read_only=True)
    phone = s.CharField(
        source="profile.phone", max_length=30, required=False, allow_blank=True
    )
    admitted = s.DateField(source="profile.admitted", required=False)
    last_seen = s.DateTimeField(source="profile.last_seen", read_only=True)
    can_add = s.BooleanField(source="profile.can_add", required=False)
    can_group = s.BooleanField(source="profile.can_group", required=False)
    avatar = s.IntegerField(source="profile.avatar_id", read_only=True, allow_null=True)
    photo = s.FileField(write_only=True, required=False)
    password = s.CharField(
        write_only=True, required=False, trim_whitespace=False, max_length=256
    )
    classrooms = s.PrimaryKeyRelatedField(
        many=True, queryset=m.Classroom.objects.all(), required=False, write_only=True
    )
    groups = s.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "first_name",
            "last_name",
            "email",
            "password",
            "role",
            "photo",
            "phone",
            "avatar",
            "admitted",
            "temporary",
            "archived",
            "last_login",
            "last_seen",
            "is_active",
            "can_add",
            "can_group",
            "classrooms",
            "groups",
        ]
        read_only_fields = ["is_active", "last_login"]
        extra_kwargs = {"username": {"required": False}}

    def get_role(self, obj) -> str:
        return role(obj)

    def get_groups(self, obj) -> list[int]:
        rooms = obj.enrollment_set.all()
        scope = self.context.get("scope")
        if scope and not scope.admin:
            rooms = rooms.filter(classroom__in=scope.groups)
        return list(rooms.values_list("classroom_id", flat=True))

    def validate(self, data):
        if self.instance and "password" in data:
            raise s.ValidationError("Parolni alohida almashtiring.")
        if not self.instance and (
            not data.get("first_name") or not data.get("last_name")
        ):
            raise s.ValidationError("Ism va familiya kerak.")
        if (
            not self.context.get("teacher")
            and not self.instance
            and not data.get("classrooms")
        ):
            raise s.ValidationError("Guruh tanlang.")
        return data

    def save_person(self, user, data):
        profile, _ = m.Profile.objects.get_or_create(user=user)
        for key, value in data.pop("profile", {}).items():
            setattr(profile, key, value)
        if "photo" in data:
            profile.avatar = upload(data.pop("photo"), "image")
        for key, value in data.items():
            setattr(user, key, value)
        user.save()
        profile.save()
        return user

    def create(self, data):
        password = data.pop("password", None) or secrets.token_urlsafe(12)
        user = User(username=data.pop("username", None) or "edu" + secrets.token_hex(4))
        user.first_name, user.last_name = data["first_name"], data["last_name"]
        check_password(password, user)
        user.set_password(password)
        user.save()
        m.Profile.objects.create(
            user=user, teacher=self.context.get("teacher", False), temporary=True
        )
        self.generated = password
        return self.update(user, data)

    def update(self, instance, data):
        if "classrooms" in data:
            rooms = data.pop("classrooms")
            instance.enrollment_set.all().delete()
            for room in set(rooms):
                m.Enrollment.objects.create(student=instance, classroom=room)
        return self.save_person(instance, data)


class ChangePassword(s.Serializer):
    old_password = s.CharField(trim_whitespace=False)
    new_password = s.CharField(max_length=256, trim_whitespace=False)
