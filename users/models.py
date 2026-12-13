import secrets

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models as m
from django.utils import timezone

User = settings.AUTH_USER_MODEL


def new_code():  # Historical migration 0001
    return secrets.token_hex(6).upper()


def ref(model, **kwargs):
    return m.ForeignKey(model, on_delete=m.PROTECT, **kwargs)


def number(default=1):
    return m.PositiveIntegerField(default=default, validators=[MinValueValidator(1)])


class Asset(m.Model):
    name = m.CharField(max_length=180)
    content = m.BinaryField()
    mime = m.CharField(max_length=100)


def asset():
    return ref(Asset, null=True, blank=True, related_name="+")


class Profile(m.Model):
    user = m.OneToOneField(User, on_delete=m.CASCADE)
    teacher = m.BooleanField(default=False)
    can_add = m.BooleanField(default=False)
    can_group = m.BooleanField(default=False)
    temporary = m.BooleanField(default=False)
    archived = m.BooleanField(default=False)
    phone = m.CharField(max_length=30, blank=True)
    avatar = asset()
    admitted = m.DateField(default=timezone.localdate)
    last_seen = m.DateTimeField(null=True)


class Course(m.Model):
    level = m.CharField(max_length=80,blank=True)
    published = m.BooleanField(default=True)
    created = m.DateTimeField(default=timezone.now,editable=False)
    missing_as_zero = m.BooleanField(default=False)
    name = m.CharField(max_length=140)
    teacher = ref(User, related_name="courses")
    description = m.TextField(blank=True)
    cover = asset()
    active = m.BooleanField(default=True)


class Classroom(m.Model):
    description = m.TextField(blank=True)
    color = m.CharField(max_length=7,default="#DCEAFF")
    level = m.CharField(max_length=40, blank=True)
    section = m.CharField(max_length=40, blank=True)
    name = m.CharField(max_length=100, unique=True)
    course = ref(Course, null=True, related_name="rooms")
    teacher = ref(User, null=True, related_name="rooms")
    days = m.CharField(max_length=120, blank=True)
    time = m.TimeField(null=True, blank=True)
    start = m.DateField(null=True, blank=True)
    end = m.DateField(null=True, blank=True)
    active = m.BooleanField(default=True)

    def __str__(self):
        return self.name


class Enrollment(m.Model):
    student = m.ForeignKey(User, on_delete=m.CASCADE)
    classroom = ref(Classroom)

    class Meta:
        unique_together = ("student", "classroom")


class Module(m.Model):
    course = ref(Course)
    name = m.CharField(max_length=160)
    position = number()

    class Meta:
        ordering = ("course", "position", "id")


class Lesson(m.Model):
    module = ref(Module)
    name = m.CharField(max_length=160)
    position = number()
    description = m.TextField(blank=True)
    cover = asset()
    published = m.BooleanField(default=True)

    class Meta:
        ordering = ("module", "position", "id")


class Video(m.Model):
    lesson = ref(Lesson)
    url = m.URLField(blank=True, max_length=800)
    file = asset()
    duration = m.PositiveIntegerField(default=0)


class Material(m.Model):
    archived = m.BooleanField(default=False)
    lesson = ref(Lesson)
    name = m.CharField(max_length=160)
    url = m.URLField(blank=True, max_length=800)
    file = asset()


class Progress(m.Model):
    lesson = ref(Lesson)
    student = ref(User)
    seconds = m.PositiveIntegerField(default=0)
    completed = m.BooleanField(default=False)
    updated = m.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ("lesson", "student")


class Assignment(m.Model):
    opens = m.DateTimeField(null=True,blank=True)
    group = ref(Classroom)
    lesson = ref(Lesson, blank=True, null=True)
    student = ref(User, blank=True, null=True)
    name = m.CharField(max_length=150)
    description = m.TextField(blank=True)
    file = asset()
    due = m.DateTimeField()
    maximum = number(100)
    allow_late = m.BooleanField(default=False)
    retry = m.BooleanField(default=True)


class Submission(m.Model):
    assignment = ref(Assignment)
    student = ref(User)
    text = m.TextField(blank=True)
    url = m.URLField(blank=True, max_length=800)
    file = asset()
    created = m.DateTimeField(auto_now_add=True)
    late = m.BooleanField(default=False)
    status = m.CharField(
        max_length=16,
        default="sent",
        choices=[
            ("sent", "Topshirildi"),
            ("review", "Tekshirilmoqda"),
            ("redo", "Qayta ishlash"),
            ("graded", "Baholandi"),
        ],
    )
    feedback = m.TextField(blank=True)


class SubmissionFile(m.Model):
    submission = ref(Submission, related_name="attachments")
    asset = ref(Asset)
    name = m.CharField(max_length=180)


class Assessment(m.Model):
    group = ref(Classroom)
    name = m.CharField(max_length=150)
    kind = m.CharField(max_length=60,default="Nazorat ishi")
    maximum = number(100)
    pass_percent = m.PositiveSmallIntegerField(default=60)
    date = m.DateField(default=timezone.localdate)
    class Meta:
        unique_together = ("group","name","date")

class Grade(m.Model):
    assessment = ref(Assessment, null=True,blank=True)
    group = ref(Classroom)
    student = ref(User)
    submission = m.OneToOneField(Submission, null=True, blank=True, on_delete=m.PROTECT)
    name = m.CharField(max_length=150)
    kind = m.CharField(max_length=60, default="Faollik")
    score = m.PositiveIntegerField()
    maximum = number(100)
    feedback = m.TextField(blank=True)
    date = m.DateField(default=timezone.localdate)

    class Meta:
        constraints = [
            m.UniqueConstraint(fields=["assessment","student"],name="assessment_once"),
            m.CheckConstraint(
                condition=m.Q(score__lte=m.F("maximum"), maximum__gt=0),
                name="valid_score",
            )
        ]


class GradeHistory(m.Model):
    grade = ref(Grade)
    teacher = ref(User)
    old = m.PositiveIntegerField(null=True)
    score = m.PositiveIntegerField()
    reason = m.TextField()
    created = m.DateTimeField(auto_now_add=True)


class Attendance(m.Model):
    note = m.TextField(blank=True)
    session = ref("LessonSession",null=True,blank=True)
    group = ref(Classroom)
    student = ref(User)
    date = m.DateField(default=timezone.localdate)
    period = number()
    status = m.CharField(
        max_length=10,
        choices=[
            ("present", "Keldi"),
            ("absent", "Kelmadi"),
            ("late", "Kechikdi"),
            ("excused", "Sababli kelmadi"),
        ],
    )

    class Meta:
        unique_together = ("group", "student", "date", "period")


class Subject(m.Model):
    name = m.CharField(max_length=160, unique=True)
    short_name = m.CharField(max_length=40, blank=True)
    color = m.CharField(max_length=7, default="#D8EBFF")

    def __str__(self):
        return self.name


class Schedule(m.Model):
    teacher = ref(User, null=True, related_name="scheduled_lessons")
    subject = ref(Subject, null=True)
    weekday = m.PositiveSmallIntegerField(default=1, db_index=True)
    start_time = m.TimeField(null=True)
    end_time = m.TimeField(null=True)
    lesson_number = number()
    note = m.TextField(blank=True)
    lesson_type = m.CharField(max_length=80, blank=True)
    is_active = m.BooleanField(default=True)
    repeats = m.BooleanField(default=False)
    until = m.DateField(null=True, blank=True)
    class Meta:
        constraints = [m.CheckConstraint(condition=m.Q(start__lt=m.F("end")),name="schedule_ordered")]
    group = ref(Classroom)
    name = m.CharField(max_length=160)
    start = m.DateTimeField()
    end = m.DateTimeField()
    room = m.CharField(max_length=120, blank=True)


class ScheduleException(m.Model):
    schedule = m.ForeignKey(Schedule,on_delete=m.CASCADE,related_name="exceptions")
    date = m.DateField()
    reason = m.CharField(max_length=180,blank=True)
    class Meta:
        unique_together=("schedule","date")

class LessonSession(m.Model):
    group = ref(Classroom)
    date = m.DateField()
    period = number()
    schedule = m.ForeignKey(Schedule,null=True,on_delete=m.SET_NULL)
    class Meta:
        unique_together=("group","date","period")

class Announcement(m.Model):
    student = ref(User,blank=True,null=True)
    file = asset()
    pinned = m.BooleanField(default=False)
    published = m.BooleanField(default=True)
    class Meta:
        ordering = ("-pinned","-created","-id")

    group = ref(Classroom)
    name = m.CharField(max_length=160)
    text = m.TextField()
    created = m.DateTimeField(auto_now_add=True)


class Note(m.Model):
    group = ref(Classroom)
    student = ref(User)
    teacher = ref(User, related_name="+")
    text = m.TextField()
    created = m.DateTimeField(auto_now_add=True)


class Notification(m.Model):
    user = ref(User)
    text = m.TextField()
    read = m.BooleanField(default=False)
    reminder = ref(Assignment, null=True)
    created = m.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("user", "reminder")


class ActivityLog(m.Model):
    user = ref(User)
    text = m.CharField(max_length=240)
    created = m.DateTimeField(auto_now_add=True)


class Scale(m.Model):
    count_late = m.BooleanField(default=True)
    count_excused = m.BooleanField(default=False)
    excellent = number(90)
    good = number(70)
    passing = number(60)


class ReminderSettings(m.Model):
    user = m.OneToOneField(User, on_delete=m.CASCADE)
    phone = m.CharField(max_length=18, blank=True)
    enabled = m.BooleanField(default=False)
    all_groups = m.BooleanField(default=False)


class ReminderAttempt(m.Model):
    user = m.ForeignKey(User, on_delete=m.CASCADE)
    schedule = m.ForeignKey(Schedule, on_delete=m.CASCADE)
    starts_at = m.DateTimeField()
    created = m.DateTimeField(auto_now_add=True)
    status = m.CharField(max_length=20, default="pending")

    class Meta:
        constraints = [
            m.UniqueConstraint(fields=["user", "schedule", "starts_at"], name="one_lesson_sms")
        ]


class ReminderService(m.Model):
    last_check = m.DateTimeField()
    configured = m.BooleanField()
