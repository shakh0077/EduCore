from django.contrib.auth.models import User
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import serializers, viewsets
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from . import models as m
from .assets import upload
from .permissions import Scope

MODULES = {
    "courses": m.Course,
    "groups": m.Classroom,
    "modules": m.Module,
    "lessons": m.Lesson,
    "videos": m.Video,
    "materials": m.Material,
    "progress": m.Progress,
    "assignments": m.Assignment,
    "submissions": m.Submission,
    "grades": m.Grade,
    "assessments":m.Assessment,
    "history": m.GradeHistory,
    "attendance": m.Attendance,

    "announcements": m.Announcement,
    "notifications": m.Notification,
    "notes": m.Note,
    "activity": m.ActivityLog,
    "scale": m.Scale,
}
READ_ONLY = {
    m.Submission: ["student", "created", "late", "status", "feedback"],
    m.Progress: ["student"],
    m.Attendance:["session"],
    m.Grade:["assessment"],
    m.Note: ["teacher"],
    m.Notification: ["user", "text", "reminder"],
}
BROADCAST = {
    m.Assignment: "Yangi vazifa",
    m.Schedule: "Jadval yangilandi",
    m.Announcement: "E’lon",
    m.Video: "Videodars",
}


def notify(obj):
    model = type(obj)
    if model==m.Announcement and not obj.published:
        return
    if model == m.Submission:
        for uid in User.objects.filter(is_superuser=True,is_active=True).exclude(pk=obj.assignment.group.teacher_id).values_list("id",flat=True):
            m.Notification.objects.create(user_id=uid,text=f"{obj.assignment.name} • Yangi javob")
        if obj.assignment.group.teacher_id:
            m.Notification.objects.create(
                user=obj.assignment.group.teacher,
                text=f"{obj.student.get_full_name()} • {obj.assignment.name} topshirildi",
            )
        return
    if model == m.Grade:
        m.Notification.objects.create(
            user=obj.student, text=f"{obj.name} • {obj.score}/{obj.maximum} ball"
        )
        return
    if model not in BROADCAST:
        return
    if model == m.Video:
        if not obj.lesson.published:
            return
        rows = m.Enrollment.objects.filter(
            classroom__course=obj.lesson.module.course, classroom__active=True
        )
        name = obj.lesson.name
    else:
        rows = obj.group.enrollment_set.all()
        name = obj.name
        if model in (m.Assignment,m.Announcement) and obj.student_id:
            rows = rows.filter(student=obj.student)
    m.Notification.objects.bulk_create(
        [
            m.Notification(user_id=uid, text=f"{BROADCAST[model]} • {name}")
            for uid in rows.values_list("student_id", flat=True).distinct()
        ]
    )


def require(condition, message):
    if not condition:
        raise ValidationError(message)


def check(scope, model, data, obj):
    def value(key):
        return data.get(key, getattr(obj, key, None))

    if model == m.Scale:
        require(
            0 < value("passing") < value("good") < value("excellent") <= 100,
            "Chegaralarni tekshiring.",
        )
    if model in (m.Classroom, m.Course):
        if not scope.admin:
            data["teacher"] = scope.user
        teacher = value("teacher")
        require(
            teacher
            and teacher.is_active
            and (
                teacher.is_superuser
                or getattr(getattr(teacher, "profile", None), "teacher", False)
            ),
            "Faol o‘qituvchi tanlang.",
        )
        if model == m.Course and obj and obj.rooms.exists():
            require(
                teacher == obj.teacher, "Avval biriktirilgan guruhlarni tekshiring."
            )
    if model == m.Classroom:
        course = value("course")
        require(course and course.teacher == teacher, "Kurs o‘qituvchisi mos emas.")
        if value("start") and value("end"):
            require(value("end") >= value("start"), "Sanalarni tekshiring.")
        if obj and obj.course_id and obj.course_id != course.pk:
            raise ValidationError("Boshqa kurs uchun yangi guruh oching.")
    if model == m.Schedule:
        require(value("end") > value("start"), "Tugash vaqti noto‘g‘ri.")
    group, student = value("group"), value("student")
    if group and student:
        require(
            group.enrollment_set.filter(student=student).exists(),
            "O‘quvchi ushbu guruhda emas.",
        )
    if model == m.Assessment:
        require((value("pass_percent") or 0)<=100,"Foiz 100 dan oshmaydi.")
        if obj and obj.grade_set.exists():
            raise ValidationError("Baholangan ishni o‘zgartirib bo‘lmaydi.")
    if model == m.Assignment:
        require(not value("opens") or value("opens")<value("due"),"Boshlanish muddatdan oldin bo‘lishi kerak.")
        if value("lesson"):
            require(
                value("lesson").module.course_id == group.course_id,
                "Dars guruh kursiga tegishli emas.",
            )
        if obj and obj.submission_set.exists():
            require(
                value("maximum") == obj.maximum and student == obj.student,
                "Topshirilgan vazifa chegarasi yoki egasini o‘zgartirib bo‘lmaydi.",
            )
    if model in (m.Material, m.Video):
        require(
            value("url") or value("file") or data.get("upload"),
            "Fayl yoki havola kiriting.",
        )
    if value("url"):
        require(value("url").startswith("https://"), "HTTPS havolasi kerak.")
    if model == m.Progress:
        data["student"] = scope.user
    if model == m.Note:
        data["teacher"] = scope.user
    if model == m.Submission:
        task = m.Assignment.objects.select_for_update().get(pk=data["assignment"].pk)
        require(
            data.get("text") or data.get("url") or data.get("upload"),
            "Javobni kiriting.",
        )
        late = timezone.now() > task.due
        require(not late or task.allow_late, "Topshirish muddati tugagan.")
        require(
            task.retry or not task.submission_set.filter(student=scope.user).exists(),
            "Qayta topshirish yopilgan.",
        )
        data.update(student=scope.user, late=late)
    if model == m.Grade:
        sub = value("submission")
        if sub:
            m.Assignment.objects.select_for_update().get(pk=sub.assignment_id)
            if obj and (not obj.submission or obj.submission.assignment_id!=sub.assignment_id):
                raise ValidationError("Bahoning vazifasini almashtirib bo‘lmaydi.")
            require(
                sub.student == student and sub.assignment.group == group,
                "Vazifa mos emas.",
            )
            data.update(
                maximum=sub.assignment.maximum,
                name=sub.assignment.name,
                kind="Uyga vazifa",
            )
            if not obj:
                require(
                    not m.Grade.objects.filter(
                        submission__assignment=sub.assignment, student=student
                    ).exists(),
                    "Bu vazifa baholangan. Mavjud ballni tahrirlang.",
                )
        require(
            0 <= value("score") <= (value("maximum") or 100),
            "Ball maksimal chegaradan oshdi.",
        )
        if obj:
            require(bool(sub)==bool(obj.submission),"Topshiriq bog‘lanishi o‘zgarmaydi.")
            require(value("maximum") == obj.maximum, "Maksimal ball o‘zgarmaydi.")


class AttachedFile(serializers.ModelSerializer):
    class Meta:
        model = m.SubmissionFile
        fields = ("asset", "name")


class Learning(viewsets.ModelViewSet):
    http_method_names = ["get", "post", "patch", "options", "head"]
    filter_backends = [DjangoFilterBackend]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return self.model.objects.none()
        scope = Scope(self.request.user)
        if self.model == m.Notification and self.action == "list":
            from .reports import remind

            remind(scope)
        query = scope.visible(self.model)
        if self.model == m.Submission:
            query = query.prefetch_related("attachments")
        if self.model in (m.Material, m.Video, m.Assignment, m.Submission,m.Announcement):
            query = query.select_related("file").defer("file__content")
        return query if query.ordered else query.order_by("-pk")

    def get_serializer(self, *args, **kwargs):
        serializer = super().get_serializer(*args, **kwargs)
        if "data" in kwargs:
            scope = Scope(self.request.user)
            for field in serializer.fields.values():
                if (
                    not isinstance(field, serializers.PrimaryKeyRelatedField)
                    or field.read_only
                ):
                    continue
                target = field.queryset.model
                if target == User:
                    field.queryset = (
                        User.objects.filter(
                            Q(profile__teacher=True) | Q(is_superuser=True)
                        )
                        if field.field_name == "teacher"
                        else scope.students
                    )
                else:
                    field.queryset = scope.visible(target)
        return serializer

    def permitted(self, scope, obj):
        model = self.model
        if model in (m.GradeHistory, m.ActivityLog):
            raise PermissionDenied()
        if model == m.Notification:
            if not obj:
                raise PermissionDenied()
        elif model == m.Scale:
            if not scope.admin or not obj:
                raise PermissionDenied()
        elif model == m.Progress:
            if scope.staff:
                raise PermissionDenied()
        elif model == m.Submission:
            if scope.staff != bool(obj):
                raise PermissionDenied()
        elif not scope.staff:
            raise PermissionDenied()
        if (
            model == m.Classroom
            and not obj
            and not (scope.admin or scope.user.profile.can_group)
        ):
            raise PermissionDenied()

    @transaction.atomic
    def write(self, request, obj=None):
        scope = Scope(request.user)
        model = self.model
        self.permitted(scope, obj)
        if obj:
            obj = model.objects.select_for_update().get(pk=obj.pk)
        if obj and model == m.Submission:
            require(
                request.data.get("status") in ("review", "redo"), "Holatni tanlang."
            )
            require(obj.status != "graded", "Baho qo‘yilgan. Ballni tahrirlang.")
            if request.data["status"] == "redo":
                require(obj.assignment.retry, "Avval qayta topshirishga ruxsat bering.")
            obj.status = request.data["status"]
            obj.feedback = str(request.data.get("feedback", ""))
            obj.save()
            if obj.status == "redo":
                m.Notification.objects.create(
                    user=obj.student,
                    text=f"{obj.assignment.name} • Qayta ishlash kerak",
                )
        else:
            serializer = self.get_serializer(obj, data=request.data, partial=bool(obj))
            serializer.is_valid(raise_exception=True)
            data = serializer.validated_data
            if obj:
                for field in (
                    "group",
                    "student",
                    "module",
                    "course",
                    "lesson",
                    "assignment",
                ):
                    if field in data and data[field] != getattr(obj, field):
                        if (
                            model == m.Classroom
                            and field == "course"
                            and not obj.course_id
                        ):
                            continue
                        raise ValidationError("Bog‘lanishni o‘zgartirib bo‘lmaydi.")
            check(scope, model, data, obj)
            file = data.pop("upload", None)
            if file:
                if model in (m.Course, m.Lesson):
                    data["cover"] = upload(file, "image")
                else:
                    data["file"] = upload(
                        file, "video" if model == m.Video or (model==m.Submission and file.name.lower().endswith(".mp4")) else "document"
                    )
            old = obj.score if obj and model == m.Grade else None
            reason = str(data.pop("reason", "")).strip()
            if model == m.Grade and obj:
                require(reason, "Tahrir sababini yozing.")
            try:
                obj = serializer.save()
            except IntegrityError:
                raise ValidationError("Bunday yozuv avval saqlangan.")
            if model == m.Submission:
                extra = request.FILES.getlist("upload")[:-1]
                require(
                    len(extra) < 5, "Bir javobga ko‘pi bilan 5 ta fayl biriktiring."
                )
                for source in extra:
                    attachment = upload(source)
                    m.SubmissionFile.objects.create(
                        submission=obj, asset=attachment, name=attachment.name
                    )
            if model == m.Grade:
                m.GradeHistory.objects.create(
                    grade=obj,
                    teacher=request.user,
                    old=old,
                    score=obj.score,
                    reason=reason or "Birinchi baho",
                )
                if obj.submission:
                    obj.submission.status = "graded"
                    obj.submission.feedback = obj.feedback
                    obj.submission.save()
            if model == m.Lesson and obj.published and "published" in data:
                for video in obj.video_set.all():
                    notify(video)
            notify(obj)
        if model not in (m.Progress, m.Notification):
            m.ActivityLog.objects.create(
                user=request.user, text=f"{request.method} • {self.basename} #{obj.pk}"
            )
        return Response(
            self.get_serializer(obj).data,
            status=201 if request.method == "POST" else 200,
        )

    def create(self, request):
        return self.write(request)

    def partial_update(self, request, pk=None):
        return self.write(request, self.get_object())


def endpoint(model):
    fields = {field.name for field in model._meta.fields}
    readonly = READ_ONLY.get(model, []) + list(fields & {"file", "cover"})
    attrs = {
        "Meta": type(
            "Meta",
            (),
            dict(
                model=model, fields="__all__", read_only_fields=readonly, validators=[]
            ),
        )
    }
    if model == m.Submission:
        attrs["attachments"] = AttachedFile(many=True, read_only=True)
    if model == m.Course:
        attrs["Meta"].extra_kwargs = {"teacher": {"required": False}}
    if fields & {"file", "cover"}:
        if "file" in fields:
            attrs["filename"] = serializers.CharField(
                source="file.name", read_only=True, default=""
            )
        attrs["upload"] = serializers.FileField(write_only=True, required=False)
    if model == m.Grade:
        attrs["reason"] = serializers.CharField(
            write_only=True, required=False, allow_blank=True
        )
    serializer = type(
        model.__name__ + "Serializer", (serializers.ModelSerializer,), attrs
    )
    return type(
        model.__name__ + "View",
        (Learning,),
        dict(
            model=model,
            serializer_class=serializer,
            filterset_fields=list(
                fields
                & {
                    "group",
                    "course",
                    "lesson",
                    "module",
                    "assignment",
                    "student",
                    "date",
                }
            ),
        ),
    )
