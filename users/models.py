import secrets

from django.conf import settings
from django.db import models


def new_code():
    return secrets.token_hex(6).upper()


class Classroom(models.Model):
    name = models.CharField("Sinf", max_length=100, unique=True)
    code = models.CharField("Taklif kodi", max_length=12, unique=True, default=new_code, editable=False)
    accepting = models.BooleanField("Qabul ochiq", default=True)

    def __str__(self):
        return self.name


class Enrollment(models.Model):
    student = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    classroom = models.ForeignKey(Classroom, on_delete=models.PROTECT)

    def __str__(self):
        return f"{self.student} — {self.classroom}"
