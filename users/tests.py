from datetime import timedelta
from io import BytesIO

from django.contrib.auth.models import User
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.utils import timezone
from openpyxl import load_workbook
from rest_framework.test import APIClient

from . import models as m


@override_settings(PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"])
class School(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.password = "strong-Class980!"
        self.admin = User.objects.create_superuser(
            username="owner", password=self.password
        )
        self.t = User.objects.create_user("teacher", password=self.password)
        self.s = User.objects.create_user("learner", password=self.password)
        self.other = User.objects.create_user("other", password=self.password)
        for user in (self.admin, self.t, self.s, self.other):
            m.Profile.objects.create(user=user, teacher=user == self.t)
        self.course = m.Course.objects.create(teacher=self.t, name="Python")
        self.room = m.Classroom.objects.create(
            course=self.course, teacher=self.t, name="G1"
        )
        m.Enrollment.objects.create(student=self.s, classroom=self.room)
        self.as_user(self.t)

    def as_user(self, user):
        self.client.force_authenticate(user=user)

    def post(self, path, data, code=201, method="post", fmt="json"):
        response = getattr(self.client, method)("/api/" + path + "/", data, format=fmt)
        self.assertEqual(response.status_code, code, response.content[:500])
        return response.json() if response.content else None

    def test_accounts(self):
        data = dict(first_name="Olim", last_name="Aliyev", classrooms=[self.room.pk])
        self.post("students", data, 403)
        self.as_user(self.admin)
        result = self.post("students", data)
        self.assertTrue(result["temporary"])
        self.as_user(None)
        login = self.post(
            "auth/login",
            dict(username=result["username"], password=result["temporary_password"]),
            200,
        )
        self.client.credentials(HTTP_AUTHORIZATION="Bearer " + login["access"])
        self.assertEqual(self.client.get("/api/dashboard/").status_code, 403)
        self.post(
            "auth/change-password",
            dict(old_password=result["temporary_password"], new_password=self.password),
            204,
        )
        self.assertEqual(self.client.get("/api/dashboard/").status_code, 401)
        self.post("auth/refresh", login, 401)
        login = self.post(
            "auth/login", dict(username=result["username"], password=self.password), 200
        )
        self.client.credentials(HTTP_AUTHORIZATION="Bearer " + login["access"])
        self.assertEqual(self.client.get("/api/dashboard/").status_code, 200)
        admin = APIClient()
        admin.force_authenticate(self.admin)
        self.assertEqual(
            admin.post(f"/api/students/{result['id']}/block/").status_code, 200
        )
        self.assertEqual(self.client.get("/api/dashboard/").status_code, 401)
        self.post("auth/refresh", login, 401)

    def test_isolation(self):
        self.assertEqual(
            self.client.get(f"/api/students/{self.other.pk}/").status_code, 404
        )
        self.as_user(self.s)
        self.assertEqual(
            self.client.get(f"/api/students/{self.other.pk}/").status_code, 403
        )
        self.post("grades", {}, 403)
        self.post("courses", {}, 403)
        self.assertEqual(self.client.get("/api/reports/").status_code, 403)
        self.as_user(self.other)
        self.assertEqual(self.client.get("/api/courses/").json(), [])
        self.assertEqual(self.client.get("/api/groups/").json(), [])
        self.assertEqual(self.client.post("/api/register/").status_code, 404)

    def test_learning(self):
        course = self.post("courses", dict(name="JS"))
        self.assertEqual(course["teacher"], self.t.id)
        module = self.post("modules", dict(course=self.course.pk, name="M"))
        lesson = self.post("lessons", dict(module=module["id"], name="L"))
        self.post(
            "videos", dict(lesson=lesson["id"], url="https://youtu.be/abcdefghijk")
        )
        self.post(
            "materials",
            dict(
                lesson=lesson["id"],
                name="N",
                upload=SimpleUploadedFile("test.exe", b"bad"),
            ),
            400,
            fmt="multipart",
        )
        self.as_user(self.s)
        self.assertEqual(len(self.client.get("/api/videos/").json()), 1)
        self.post("progress", dict(lesson=lesson["id"], completed=True))
        self.post("progress", dict(lesson=lesson["id"]), 400)
        self.as_user(self.other)
        self.post("progress", dict(lesson=lesson["id"]), 400)

    def task(self, **kwargs):
        return self.post(
            "assignments",
            dict(
                group=self.room.pk,
                name="A",
                maximum=50,
                due=(timezone.now() + timedelta(hours=2)).isoformat(),
                **kwargs,
            ),
        )

    def test_homework(self):
        task = self.task()
        self.as_user(self.s)
        self.client.get("/api/dashboard/")
        self.assertTrue(m.Notification.objects.filter(reminder_id=task["id"]).exists())
        self.post("submissions", dict(assignment=task["id"], text="version 1"))
        sub = self.post(
            "submissions",
            dict(
                assignment=task["id"],
                upload=[
                    SimpleUploadedFile("y.txt", b"notes"),
                    SimpleUploadedFile("x.py", b"print(1)"),
                ],
            ),
            fmt="multipart",
        )
        self.assertEqual(m.Submission.objects.count(), 2)
        self.assertEqual(len(sub["attachments"]), 1)
        path = f"/api/files/{sub['file']}/"
        extra = f"/api/files/{sub['attachments'][0]['asset']}/"
        self.assertEqual(self.client.get(extra).status_code, 200)
        self.assertEqual(self.client.get(path).status_code, 200)
        self.as_user(self.other)
        self.assertEqual(self.client.get(path).status_code, 404)
        self.assertEqual(self.client.get(extra).status_code, 404)
        self.as_user(self.t)
        data = dict(
            group=self.room.pk,
            student=self.s.pk,
            submission=sub["id"],
            name="A",
            score=51,
        )
        self.post("grades", data, 400)
        grade = self.post("grades", dict(data, score=42, feedback="Yaxshi"))
        url = "grades/" + str(grade["id"])
        self.post(url, {"score": 48}, 400, "patch")
        self.post(url, {"score": 48, "reason": "Tuzatish"}, 200, "patch")
        self.assertEqual(m.GradeHistory.objects.last().old, 42)
        self.as_user(self.s)
        self.assertEqual(
            self.client.get("/api/grades/").json()[0]["feedback"], "Yaxshi"
        )
        self.assertEqual(
            self.client.get("/api/submissions/").json()[0]["status"], "graded"
        )
        self.assertEqual(self.client.get("/api/dashboard/").json()["percent"], 96)
        self.post(url, {"score": 50, "reason": "x"}, 403, "patch")

    def test_report(self):
        for i, score in enumerate([90, 75, 85, 95, 80, 85]):
            self.post(
                "grades",
                dict(group=self.room.pk, student=self.s.pk, name=str(i), score=score),
            )
        for i, state in enumerate(["present", "absent", "late", "excused"]):
            self.post(
                "attendance",
                dict(group=self.room.pk, student=self.s.pk, status=state, period=i + 1),
            )
        data = self.client.get("/api/reports/").json()
        self.assertEqual(
            [data[k] for k in ["score", "maximum", "percent", "attendance"]],
            [510, 600, 85, 50],
        )
        wb = load_workbook(
            BytesIO(self.client.get("/api/reports/?export=xlsx").content)
        )
        self.assertEqual(wb.active["E2"].value, 85)

    def test_browser(self):
        client = APIClient(enforce_csrf_checks=True)
        client.get("/")
        data = dict(username=self.s.username, password=self.password)
        self.assertEqual(client.post("/api/browser/login/", data).status_code, 403)
        headers = {"HTTP_X_CSRFTOKEN": client.cookies["csrftoken"].value}
        login = client.post("/api/browser/login/", data, **headers)
        self.assertTrue(login.cookies["refresh"]["httponly"])
        refreshed = client.post("/api/browser/refresh/", {}, **headers)
        self.assertEqual(refreshed.status_code, 200)
        self.post("auth/refresh", dict(refresh=login.cookies["refresh"].value), 401)
        self.assertEqual(
            client.post("/api/browser/logout/", {}, **headers).status_code, 204
        )

    def test_teacher_scope_and_permissions(self):
        self.t.profile.can_add = True
        self.t.profile.can_group = True
        self.t.profile.save()
        foreign = m.Classroom.objects.create(teacher=self.admin, name="Other")
        self.post("groups", {"course": self.course.pk, "name": "Team 2"})
        data = dict(first_name="Sami", last_name="Vali", classrooms=[foreign.pk])
        self.post("students", data, 403)
        self.post("students", dict(data, classrooms=[self.room.pk]))
        self.post("students", dict(data, classrooms=[self.room.pk], can_add=True), 403)
        self.post("groups/" + str(foreign.pk), {"name": "X"}, 404, "patch")
        self.post("announcements", dict(group=foreign.pk, name="X", text="N"), 400)
        self.post("notes", dict(group=self.room.pk, student=self.s.pk, text="Internal"))
        self.as_user(self.s)
        self.assertEqual(self.client.get("/api/notes/").json(), [])
        self.post("auth/profile", {"can_add": True, "can_group": True}, 200, "patch")
        self.s.profile.refresh_from_db()
        self.assertFalse(self.s.profile.can_add)

    def test_deadlines(self):
        task = self.task(retry=False)
        item = m.Assignment.objects.get(pk=task["id"])
        item.due = timezone.now() - timedelta(seconds=1)
        item.save()
        self.as_user(self.s)
        payload = dict(assignment=item.id, text="x")
        self.post("submissions", payload, 400)
        item.allow_late = True
        item.save()
        result = self.post("submissions", payload)
        self.assertTrue(result["late"])
        self.assertEqual(result["status"], "sent")
        self.post("submissions", payload, 400)

    def test_archive_and_reset(self):
        task = self.task()
        self.as_user(self.s)
        self.post("submissions", dict(assignment=task["id"], text="Hello"))
        self.as_user(self.admin)
        self.post(
            "grades", dict(group=self.room.pk, student=self.s.pk, name="Test", score=78)
        )
        path = f"students/{self.s.pk}/"
        self.assertTrue(self.post(path + "archive", {}, 200)["archived"])
        self.assertEqual(m.Grade.objects.count(), 1)
        self.assertEqual(m.Submission.objects.count(), 1)
        self.assertTrue(self.post(path + "activate", {}, 200)["is_active"])
        info = self.post(path + "reset-password", {}, 200)
        self.assertTrue(info["temporary"])
        self.s.refresh_from_db()
        self.assertTrue(self.s.check_password(info["temporary_password"]))

    def test_personal_task_and_draft(self):
        m.Enrollment.objects.create(student=self.other, classroom=self.room)
        self.task(student=self.s.pk)
        module = m.Module.objects.create(course=self.course, name="M")
        lesson = m.Lesson.objects.create(module=module, name="Draft", published=False)
        m.Video.objects.create(lesson=lesson, url="https://example.org/test.mp4")
        self.as_user(self.other)
        for path in ["assignments", "lessons", "videos", "notifications"]:
            self.assertEqual(self.client.get("/api/" + path + "/").json(), [])
        self.as_user(self.s)
        self.assertEqual(len(self.client.get("/api/assignments/").json()), 1)

    def test_multiple_groups(self):
        self.as_user(self.admin)
        room = m.Classroom.objects.create(teacher=self.admin, name="other")
        info = self.post(
            "students/" + str(self.s.pk),
            {"classrooms": [self.room.pk, room.pk]},
            200,
            "patch",
        )
        self.assertEqual(set(info["groups"]), {self.room.pk, room.pk})
        self.as_user(self.t)
        result = self.client.get("/api/students/").json()
        self.assertEqual(result[0]["groups"], [self.room.pk])

    def test_grade_boundaries(self):
        data = dict(group=self.room.pk, student=self.s.pk, name="exam")
        for score, label in [
            (90, "A’lo"),
            (70, "Yaxshi"),
            (60, "Qoniqarli"),
            (59, "Qoniqarsiz"),
        ]:
            self.post("grades", dict(data, score=score))
            self.assertEqual(self.client.get("/api/dashboard/").json()["label"], label)
            m.GradeHistory.objects.all().delete()
            m.Grade.objects.all().delete()

    def schedule_data(self):
        self.as_user(self.admin)
        subject = self.post(
            "subjects", dict(name="Informatika", short_name="IT B", color="#FFF0B8")
        )
        return dict(
            teacher=self.t.pk,
            subject=subject["id"],
            class_group=self.room.pk,
            weekday=timezone.localdate().isoweekday(),
            start_time="09:00",
            end_time="09:40",
            room="201",
        )

    def test_schedule_permissions(self):
        data = self.schedule_data()
        event = self.post("schedule", data)
        path = f"schedule/{event['id']}"
        self.as_user(self.t)
        for route in [
            "my",
            "weekly",
            "today",
            f"by-class/{self.room.pk}",
            f"by-teacher/{self.t.pk}",
        ]:
            self.assertEqual(
                self.client.get(f"/api/schedule/{route}/").json()[0]["id"], event["id"]
            )
        self.post("schedule", data, 400)
        self.post(path, dict(room="202"), 200, "patch")
        self.post(path,dict(teacher=self.admin.pk),403,"patch")
        self.as_user(self.s)
        self.assertEqual(self.client.delete(f"/api/{path}/").status_code, 403)
        self.as_user(self.s)
        self.assertEqual(
            self.client.get("/api/schedule/").json()[0]["teacher_name"], "teacher"
        )
        self.post("subjects", dict(name="Example"), 403)
        self.as_user(self.other)
        self.assertEqual(self.client.get("/api/schedule/weekly/").json(), [])
        self.assertEqual(self.client.get(f"/api/{path}/").status_code, 404)
        self.as_user(self.admin)
        self.assertEqual(self.post(path, dict(room="203"), 200, "patch")["room"], "203")
        self.assertEqual(self.client.delete(f"/api/{path}/").status_code, 204)
        self.assertFalse(m.Schedule.objects.exists())

    def test_schedule_conflicts(self):
        data = self.schedule_data()
        self.post("schedule", data)
        room = m.Classroom.objects.create(name="B")
        clash = dict(data, start_time="09:35", end_time="10:00")
        self.post("schedule", dict(clash, class_group=room.pk, room="202"), 400)
        self.post("schedule", dict(clash, teacher=self.admin.pk, room="202"), 400)
        self.post(
            "schedule", dict(clash, teacher=self.admin.pk, class_group=room.pk), 400
        )
        self.post("schedule", dict(clash, start_time="09:40"))
        self.post("schedule", dict(data, end_time="09:00"), 400)
        disabled = self.post("schedule", dict(data, is_active=False))
        self.post("schedule/" + str(disabled["id"]), dict(is_active=True), 400, "patch")
        self.as_user(self.s)
        self.assertEqual(len(self.client.get("/api/schedule/").json()), 2)

    def test_schedule_weeks(self):
        data = self.schedule_data()
        today = timezone.localdate()
        later = today + timedelta(days=7)
        self.post("schedule", dict(data, repeats=False, date=today.isoformat()))
        self.assertEqual(
            self.client.get(f"/api/schedule/weekly/?date={later}").json(), []
        )
        self.post(
            "schedule",
            dict(
                data,
                date=later.isoformat(),
                until=(later + timedelta(days=7)).isoformat(),
            ),
        )
        for n, count in [(0, 1), (7, 1), (14, 0)]:
            target = later + timedelta(days=n)
            rows = self.client.get(f"/api/schedule/weekly/?date={target}").json()
            self.assertEqual(len(rows), count)
            if count:
                self.assertEqual(rows[0]["start"][:10], target.isoformat())
        self.assertEqual(
            self.client.get("/api/schedule/weekly/?date=broken").status_code, 400
        )
