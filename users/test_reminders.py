from datetime import datetime, timedelta
from unittest.mock import patch

from django.contrib.auth.models import User
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from . import models as m
from .reminders import dispatch, send_sms


@override_settings(
    SMS_OWNER="owner",
    ESKIZ_EMAIL="example",
    ESKIZ_PASSWORD="example",
    ESKIZ_FROM="sender",
)
class Reminders(TestCase):
    def setUp(self):
        self.owner = User.objects.create_superuser(username="owner")
        self.teacher = User.objects.create_user(username="teacher")
        m.Profile.objects.create(user=self.owner)
        m.Profile.objects.create(user=self.teacher, teacher=True)
        self.prefs = m.ReminderSettings.objects.create(
            user=self.owner, enabled=True, phone="+998000000000"
        )
        self.start = timezone.make_aware(datetime(2027, 1, 4, 0, 5))
        self.when = self.start - timedelta(minutes=10)
        self.lesson = m.Schedule.objects.create(
            group=m.Classroom.objects.create(name="5A"),
            teacher=self.owner,
            start=self.start,
            end=self.start + timedelta(minutes=40),
            start_time=self.start.time(),
            end_time=(self.start + timedelta(minutes=40)).time(),
            name="Math",
            weekday=1,
            repeats=True,
        )
        self.client = APIClient()

    @patch("users.reminders.send_sms", return_value="accepted")
    def test_once_per_occurrence_across_midnight(self, send):
        self.assertEqual(dispatch(self.when - timedelta(seconds=1)), 0)
        self.assertEqual(dispatch(self.when), 1)
        self.assertEqual(dispatch(self.when + timedelta(seconds=15)), 0)
        self.assertEqual(dispatch(self.when + timedelta(days=7)), 1)
        self.assertEqual(send.call_count, 2)
        self.assertIn("00:05", send.call_args.args[1])
        self.assertIn("5A", send.call_args.args[1])

    @patch("users.reminders.send_sms", return_value="accepted")
    def test_scope_and_end_date(self, send):
        self.lesson.teacher = self.teacher
        self.lesson.until = self.start.date()
        self.lesson.save()
        self.assertEqual(dispatch(self.when), 0)
        self.prefs.all_groups = True
        self.prefs.save()
        self.assertEqual(dispatch(self.when + timedelta(days=7)), 0)
        self.assertEqual(dispatch(self.when), 1)
        send.assert_called_once()

    @patch("users.reminders.send_sms", side_effect=TimeoutError())
    def test_no_replay_on_uncertain_response(self, send):
        self.assertEqual(dispatch(self.when), 0)
        self.assertEqual(dispatch(self.when), 0)
        self.assertEqual(m.ReminderAttempt.objects.get().status, "unconfirmed")
        send.assert_called_once()

    @patch("users.reminders.send_sms")
    def test_disabled_and_unconfigured(self, send):
        with override_settings(ESKIZ_PASSWORD=""):
            self.assertEqual(dispatch(self.when), 0)
        self.lesson.is_active = False
        self.lesson.save()
        self.assertEqual(dispatch(self.when), 0)
        self.lesson.is_active = True
        self.lesson.save()
        self.prefs.enabled = False
        self.prefs.save()
        self.assertEqual(dispatch(self.when), 0)
        send.assert_not_called()

    def test_permissions(self):
        path = "/api/auth/lesson-sms/"
        self.client.force_authenticate(self.teacher)
        self.assertEqual(self.client.get(path).status_code, 403)
        self.client.force_authenticate(self.owner)
        self.assertEqual(
            self.client.patch(path, {"phone": "123"}, format="json").status_code, 400
        )
        data = self.client.patch(
            path, {"phone": "+998 00 000 00 00"}, format="json"
        ).json()
        self.assertEqual(data["phone"], self.prefs.phone)
        self.assertNotIn("password", data)

    @patch(
        "users.reminders.eskiz",
        side_effect=[{"data": {"token": "test"}}, {"id": "1", "status": "waiting"}],
    )
    def test_provider(self, gateway):
        self.assertEqual(send_sms(self.prefs.phone, "EDUCORE"), "accepted")
        self.assertEqual(gateway.call_args.args[1]["mobile_phone"], "998000000000")
