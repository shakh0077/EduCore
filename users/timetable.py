from datetime import date, datetime, timedelta

from django.contrib.auth.models import User
from django.db import connection, transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import serializers as s, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from . import models as m
from .permissions import Scope


def monday(day):
    return day - timedelta(days=day.weekday())


def first_day(item):
    return timezone.localdate(item.start)


def last_day(item):
    return (item.until or date.max) if item.repeats else first_day(item)


def occurrence(item, week):
    day = week + timedelta(days=item.weekday - 1)
    if first_day(item)<=day<=last_day(item) and not any(ex.date==day for ex in item.exceptions.all()):
        return day
    return None


def at(day, time):
    return timezone.make_aware(datetime.combine(day, time))


def schedule_lock():
    # Serialize collision checks across workers. SQLite uses BEGIN IMMEDIATE.
    if connection.vendor == "postgresql":
        with connection.cursor() as cursor:
            cursor.execute("SELECT pg_advisory_xact_lock(271027)")


class SubjectSerializer(s.ModelSerializer):
    color = s.RegexField(r"^#[a-fA-F0-9]{6}$", required=False)

    class Meta:
        model = m.Subject
        fields = ["id", "name", "short_name", "color"]


class Subjects(viewsets.ModelViewSet):
    serializer_class = SubjectSerializer
    http_method_names = ["get", "post", "patch", "head", "options"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return m.Subject.objects.none()
        scope = Scope(self.request.user)
        if scope.admin:
            return m.Subject.objects.all().order_by("name")
        if scope.staff:
            return m.Subject.objects.all().order_by("name")
        return m.Subject.objects.filter(
            pk__in=scope.visible(m.Schedule).values("subject")
        )

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if request.method=="POST" and not Scope(request.user).staff:
            raise PermissionDenied()
        if request.method == "PATCH" and not request.user.is_superuser:
            raise PermissionDenied()


class Slot(s.ModelSerializer):
    class_group = s.PrimaryKeyRelatedField(
        source="group", queryset=m.Classroom.objects.all()
    )
    group = s.IntegerField(source="group_id", read_only=True)
    class_name = s.CharField(source="group.name", read_only=True)
    teacher = s.PrimaryKeyRelatedField(
        queryset=User.objects.filter(is_active=True).filter(
            Q(is_superuser=True) | Q(profile__teacher=True)
        )
    )
    teacher_name = s.SerializerMethodField()
    subject = s.PrimaryKeyRelatedField(queryset=m.Subject.objects.all())
    name = s.CharField(source="subject.name", read_only=True)
    short_name = s.CharField(source="subject.short_name", read_only=True)
    color = s.CharField(source="subject.color", read_only=True)
    weekday = s.IntegerField(min_value=1, max_value=7)
    start_time = s.TimeField(input_formats=["%H:%M", "%H:%M:%S"], format="%H:%M")
    end_time = s.TimeField(input_formats=["%H:%M", "%H:%M:%S"], format="%H:%M")
    date = s.DateField(required=False)

    class Meta:
        model = m.Schedule
        fields = [
            "id",
            "teacher",
            "teacher_name",
            "class_group",
            "group",
            "class_name",
            "subject",
            "name",
            "short_name",
            "color",
            "weekday",
            "start_time",
            "end_time",
            "date",
            "start",
            "end",
            "lesson_number",
            "room",
            "note",
            "lesson_type",
            "repeats",
            "until",
            "is_active",
        ]
        read_only_fields = ["start", "end"]

    def get_teacher_name(self, item) -> str:
        if not item.teacher:
            return "Biriktirilmagan"
        return item.teacher.get_full_name() or item.teacher.username

    def to_representation(self, item):
        result = super().to_representation(item)
        start = first_day(item)
        result["date"] = start.isoformat()
        result["skipped"]=[ex.date.isoformat() for ex in item.exceptions.all()]
        week = self.context.get("week")
        if item.repeats:
            day=week+timedelta(days=item.weekday-1) if week else max(start,monday(timezone.localdate())+timedelta(days=item.weekday-1))
            if (
                not week
                and at(day, item.end_time) < timezone.now()
                and day + timedelta(days=7) <= last_day(item)
            ):
                day += timedelta(days=7)
            if not week:
                excluded={ex.date for ex in item.exceptions.all()}
                while day in excluded and day<last_day(item):
                    day+=timedelta(days=7)
                if day>last_day(item) or day in excluded:
                    day=start
            result["start"] = at(day, item.start_time).isoformat()
            result["end"] = at(day, item.end_time).isoformat()
        return result

    def validate(self, data):
        obj = self.instance

        def get(key, default=None):
            return data.get(key, getattr(obj, key, default))

        request=self.context.get("request")
        if request and not request.user.is_superuser:
            scope=Scope(request.user)
            if not scope.staff or get("teacher")!=scope.user or not scope.groups.filter(pk=get("group").pk).exists():
                raise PermissionDenied()
        day = data.pop("date", None)
        if day and not 1900 <= day.year <= 9998:
            raise ValidationError("Sanani tekshiring.")
        weekday = get("weekday")
        if day and day.isoweekday() != weekday:
            raise ValidationError("Hafta kuni sana bilan mos emas.")
        if not day:
            day = monday(first_day(obj) if obj else timezone.localdate()) + timedelta(
                days=weekday - 1
            )
        begin, finish = get("start_time"), get("end_time")
        if begin >= finish or begin.second or finish.second:
            raise ValidationError(
                "Tugash vaqti boshlanishdan keyin bo‘lsin. Vaqtni daqiqalarda kiriting."
            )
        if not get("teacher") or not get("subject"):
            raise ValidationError("Fan va o‘qituvchini tanlang.")
        recurring = get("repeats", True)
        until = get("until") if recurring else None
        if until and until < day:
            raise ValidationError("Takrorlashning oxirgi sanasi noto‘g‘ri.")
        data.update(
            start=at(day, begin),
            end=at(day, finish),
            repeats=recurring,
            until=until,
            name=get("subject").name,
        )
        if not get("is_active", True):
            return data
        room = get("room", "").strip()
        data["room"] = room
        others = m.Schedule.objects.filter(
            is_active=True, weekday=weekday, start_time__lt=finish, end_time__gt=begin
        )
        if obj:
            others = others.exclude(pk=obj.pk)
        limit = (until or date.max) if recurring else day
        for event in others:
            if first_day(event) > limit or last_day(event) < day:
                continue
            if not recurring and not occurrence(event,monday(day)):
                continue
            if event.teacher_id == get("teacher").pk:
                raise ValidationError("O‘qituvchining bu vaqtda boshqa darsi bor.")
            if event.group_id == get("group").pk:
                raise ValidationError("Sinf bu vaqtda band.")
            if room and room.casefold() == event.room.strip().casefold():
                raise ValidationError("Xona bu vaqtda band.")
        return data


def announce(item, text):
    students = item.group.enrollment_set.values_list("student_id", flat=True)
    m.Notification.objects.bulk_create(
        [
            m.Notification(
                user_id=uid, text=f"{text} • {item.name} • {item.start_time:%H:%M}"
            )
            for uid in students
        ]
    )


class Timetable(viewsets.ModelViewSet):
    serializer_class = Slot
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):
            return m.Schedule.objects.none()
        query = Scope(self.request.user).visible(m.Schedule)
        if self.action in ("list", "weekly", "today", "my", "by_class", "by_teacher"):
            for key, field in [
                ("teacher", "teacher_id"),
                ("class_group", "group_id"),
                ("subject", "subject_id"),
                ("weekday", "weekday"),
            ]:
                raw = self.request.query_params.get(key)
                if raw:
                    query = query.filter(
                        **{
                            field: s.IntegerField(
                                min_value=1, max_value=2147483647
                            ).run_validation(raw)
                        }
                    )
        return query.prefetch_related("exceptions").select_related("teacher", "subject", "group").order_by(
            "weekday", "start_time", "group__name", "pk"
        )

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if (
            request.method in ("POST", "PATCH", "DELETE")
            and not Scope(request.user).staff
        ):
            raise PermissionDenied()

    @transaction.atomic
    def create(self, request, *args, **kwargs):
        schedule_lock()
        return super().create(request, *args, **kwargs)

    @transaction.atomic
    def partial_update(self, request, *args, **kwargs):
        schedule_lock()
        return super().partial_update(request, *args, **kwargs)

    @transaction.atomic
    def destroy(self, request, *args, **kwargs):
        schedule_lock()
        return super().destroy(request, *args, **kwargs)

    def log(self, item):
        m.ActivityLog.objects.create(
            user=self.request.user, text=f"Jadval • {self.request.method} #{item.pk}"
        )

    def perform_create(self, serializer):
        item = serializer.save()
        self.log(item)
        if item.is_active:
            announce(item, "Yangi dars")

    def perform_update(self, serializer):
        old = serializer.instance
        if old.is_active and (
            serializer.validated_data.get("group", old.group) != old.group
            or not serializer.validated_data.get("is_active", True)
        ):
            announce(old, "Dars bekor qilindi")
        item = serializer.save()
        self.log(item)
        if item.is_active:
            announce(item, "Jadval yangilandi")

    def perform_destroy(self, item):
        self.log(item)
        if item.is_active:
            announce(item, "Dars bekor qilindi")
        item.delete()

    @action(detail=False)
    def weekly(self, request):
        value = request.query_params.get("date")
        day = s.DateField().run_validation(value) if value else timezone.localdate()
        if not 1900 <= day.year <= 9998:
            raise ValidationError("Sanani tekshiring.")
        week = monday(day)
        rows = [x for x in self.get_queryset() if occurrence(x, week)]
        return Response(Slot(rows, many=True, context={"week": week}).data)

    @action(detail=False)
    def today(self, request):
        day = timezone.localdate()
        rows = [
            x
            for x in self.get_queryset().filter(
                weekday=day.isoweekday(), is_active=True
            )
            if occurrence(x, monday(day))
        ]
        return Response(Slot(rows, many=True, context={"week": monday(day)}).data)

    @action(detail=False)
    def my(self, request):
        rows = self.get_queryset()
        if request.user.is_superuser:
            rows = rows.filter(teacher=request.user)
        return Response(self.get_serializer(rows, many=True).data)

    @action(detail=False, url_path=r"by-class/(?P<class_id>[0-9]+)")
    def by_class(self, request, class_id=None):
        return Response(
            self.get_serializer(
                self.get_queryset().filter(group_id=class_id), many=True
            ).data
        )

    @action(detail=False, url_path=r"by-teacher/(?P<teacher_id>[0-9]+)")
    def by_teacher(self, request, teacher_id=None):
        return Response(
            self.get_serializer(
                self.get_queryset().filter(teacher_id=teacher_id), many=True
            ).data
        )

    @action(detail=False,url_path="weekly-workload")
    def workload(self,request):
        rows=[r for r in self.weekly(request).data if r["is_active"]]
        minutes=sum(int((datetime.fromisoformat(r["end"])-datetime.fromisoformat(r["start"])).total_seconds()/60) for r in rows)
        return Response({"lessons":len(rows),"minutes":minutes,"hours":round(minutes/60,2),
            "groups":len(set(r["group"] for r in rows)),
            "days":[sum(r["weekday"]==d for r in rows) for d in range(1,8)]})

    @action(detail=False,methods=["get","post","delete"])
    @transaction.atomic
    def exceptions(self,request):
        query=self.get_queryset()
        if request.method=="GET":
            return Response(list(m.ScheduleException.objects.filter(schedule__in=query).order_by("date").values("id","schedule_id","date","reason","schedule__group__name")))
        schedule_lock()
        if request.method=="DELETE":
            key=s.IntegerField(min_value=1).run_validation(request.query_params.get("id"))
            item=m.ScheduleException.objects.filter(schedule__in=query,pk=key).first()
            if not item:
                raise PermissionDenied()
            slot=item.schedule
            item.delete()
            check=Slot(slot,data={},partial=True,context={"request":request})
            check.is_valid(raise_exception=True)
            announce(slot,"Dars tiklandi")
            self.log(slot)
            return Response(status=204)
        start=s.DateField().run_validation(request.data.get("date"))
        end=s.DateField().run_validation(request.data.get("until") or start.isoformat())
        if not 0 <= (end-start).days <= 365:
            raise ValidationError("Davr bir yil ichida bo‘lsin.")
        reason=s.CharField(max_length=180,allow_blank=True).run_validation(request.data.get("reason",""))
        if request.data.get("schedule"):
            query=query.filter(pk=s.IntegerField().run_validation(request.data["schedule"]))
        if not query.exists():
            raise PermissionDenied()
        count=0
        for slot in query.filter(is_active=True):
            changed=False
            day=start+timedelta(days=(slot.weekday-start.isoweekday())%7)
            while day<=end:
                if occurrence(slot,monday(day)):
                    _,created=m.ScheduleException.objects.get_or_create(schedule=slot,date=day,defaults={"reason":reason})
                    if created:
                        count+=1
                        changed=True
                day+=timedelta(days=7)
            if changed:
                announce(slot,"Dars bekor qilindi")
                self.log(slot)
        return Response({"cancelled":count})
