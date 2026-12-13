"""One opt-in phone per installation. Times use the school's local timezone."""

import json
import re
from datetime import timedelta
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener

from django.conf import settings
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import ReminderAttempt, ReminderService, ReminderSettings, Schedule
from .timetable import monday, occurrence


def configured():
    return bool(
        settings.ESKIZ_EMAIL and settings.ESKIZ_PASSWORD and settings.ESKIZ_FROM
    )


class Options(serializers.ModelSerializer):
    class Meta:
        model = ReminderSettings
        fields = ["enabled", "phone", "all_groups"]

    def validate(self, attrs):
        phone = re.sub(r"[ ()-]", "", attrs.get("phone", self.instance.phone))
        if phone and not re.fullmatch(r"\+?998[0-9]{9}", phone):
            raise serializers.ValidationError(
                "Raqamni +998 va 9 ta raqam bilan kiriting."
            )
        if attrs.get("enabled", self.instance.enabled) and not phone:
            raise serializers.ValidationError(
                "SMS uchun telefon raqamingizni kiriting."
            )
        attrs["phone"] = "+" + phone.lstrip("+") if phone else ""
        if attrs.get("all_groups", False) and not self.instance.user.is_superuser:
            raise PermissionDenied()
        return attrs


class Preferences(APIView):
    serializer_class = Options

    def options_for(self, user):
        if user.username != settings.SMS_OWNER or not (
            user.is_superuser or user.profile.teacher
        ):
            raise PermissionDenied()
        return ReminderSettings.objects.get_or_create(user=user)[0]

    def get(self, request):
        current = self.options_for(request.user)
        service = ReminderService.objects.filter(pk=1).first()
        online = bool(
            service and service.last_check >= timezone.now() - timedelta(seconds=95)
        )
        last = (
            ReminderAttempt.objects.filter(user=request.user)
            .order_by("-created")
            .first()
        )
        return Response(
            {
                **Options(current).data,
                "online": online,
                "configured": service.configured if online else configured(),
                "last_status": last.status if last else None,
                "last_time": last.created if last else None,
            }
        )

    def patch(self, request):
        form = Options(self.options_for(request.user), data=request.data, partial=True)
        form.is_valid(raise_exception=True)
        form.save()
        return self.get(request)


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def eskiz(path, fields, token=None):
    headers = {"Accept": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    req = Request(
        "https://notify.eskiz.uz/api/" + path,
        data=urlencode(fields).encode(),
        headers=headers,
    )
    with build_opener(NoRedirect()).open(req, timeout=8) as response:
        return json.load(response)


def send_sms(number, message):
    auth = eskiz(
        "auth/login",
        {"email": settings.ESKIZ_EMAIL, "password": settings.ESKIZ_PASSWORD},
    )
    token = auth["data"]["token"]
    response = eskiz(
        "message/sms/send",
        {
            "from": settings.ESKIZ_FROM,
            "mobile_phone": number.lstrip("+"),
            "message": message,
        },
        token,
    )
    return (
        "accepted"
        if response.get("id") or response.get("status") in ("success", "waiting")
        else "unconfirmed"
    )


def dispatch(now=None):
    now = timezone.localtime(now)
    ready = configured()
    ReminderService.objects.update_or_create(
        pk=1, defaults={"last_check": now, "configured": ready}
    )
    if not ready:
        return 0
    pref = (
        ReminderSettings.objects.select_related("user", "user__profile")
        .filter(
            enabled=True,
            user__is_active=True,
            user__username=settings.SMS_OWNER,
            user__profile__archived=False,
            user__profile__temporary=False,
        )
        .exclude(phone="")
        .first()
    )
    if not pref or not (pref.user.is_superuser or pref.user.profile.teacher):
        return 0
    target = (now + timedelta(minutes=10)).replace(second=0, microsecond=0)
    events = Schedule.objects.select_related("group", "subject").filter(
        is_active=True,
        group__active=True,
        weekday=target.isoweekday(),
        start_time=target.time(),
    )
    if not (pref.user.is_superuser and pref.all_groups):
        events = events.filter(teacher=pref.user)
    sent = 0
    for event in events:
        if not occurrence(event, monday(target.date())):
            continue
        # Commit the unique claim before contacting the gateway. A timeout
        # can mean the provider already accepted the SMS, so never replay it.
        attempt, created = ReminderAttempt.objects.get_or_create(
            user=pref.user, schedule=event, starts_at=target
        )
        if not created:
            continue
        subject = (
            event.subject.short_name or event.subject.name
            if event.subject
            else event.name
        )
        text = f"EDUCORE: {event.group.name[:24]}, {subject[:32]}. Dars {target:%H:%M} da boshlanadi. 10 daqiqa qoldi."
        try:
            attempt.status = send_sms(pref.phone, text)
        except (OSError, ValueError, KeyError, TypeError, AttributeError):
            attempt.status = "unconfirmed"
        attempt.save(update_fields=["status"])
        sent += int(attempt.status == "accepted")
    return sent
