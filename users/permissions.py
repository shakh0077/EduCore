from functools import cached_property

from django.contrib.auth.models import User
from django.db.models import Q
from django.utils import timezone
from rest_framework.permissions import BasePermission

from . import models as m


class Ready(BasePermission):
    message = "Avval vaqtinchalik parolni o‘zgartiring."

    def has_permission(self, request, view):
        if not request.user.is_authenticated:
            return False
        p, _ = m.Profile.objects.get_or_create(user=request.user)
        if p.archived or p.temporary:
            return False
        now = timezone.now()
        if not p.last_seen or (now - p.last_seen).total_seconds() > 120:
            m.Profile.objects.filter(pk=p.pk).update(last_seen=now)
        request.user.profile = p
        return True


def role(user):
    if user.is_superuser:
        return "admin"
    return "teacher" if user.profile.teacher else "student"


class Scope:
    def __init__(self, user):
        self.user = user
        self.admin = user.is_superuser
        self.staff = self.admin or role(user) == "teacher"

    @cached_property
    def groups(self):
        qs = m.Classroom.objects.all()
        if self.admin:
            return qs
        if self.staff:
            return qs.filter(teacher=self.user)
        return qs.filter(enrollment__student=self.user, active=True)

    @cached_property
    def students(self):
        qs = User.objects.filter(
            is_superuser=False, is_staff=False, profile__teacher=False
        )
        if self.admin:
            return qs
        if self.staff:
            return qs.filter(enrollment__classroom__in=self.groups).distinct()
        return qs.filter(pk=self.user.pk)

    @cached_property
    def courses(self):
        qs = m.Course.objects.all()
        if self.admin:
            return qs
        if self.staff:
            return qs.filter(teacher=self.user)
        return qs.filter(pk__in=self.groups.values("course"), active=True,published=True)

    def visible(self, model):
        q = model.objects.all()
        if model == m.Notification:
            return q.filter(user=self.user)
        if self.admin or model == m.Scale:
            return q
        if model == m.Schedule:
            if self.staff:
                return q.filter(teacher=self.user)
            return q.filter(group__in=self.groups, is_active=True)
        if model == m.ActivityLog:
            return q.filter(user=self.user)
        if model == m.Classroom:
            return self.groups
        if model == m.Course:
            return self.courses
        if model == m.Module:
            return q.filter(course__in=self.courses)
        if model == m.Lesson:
            lessons = q.filter(module__course__in=self.courses)
            return lessons if self.staff else lessons.filter(published=True)
        if model in (m.Video, m.Material, m.Progress):
            q = q.filter(lesson__in=self.visible(m.Lesson))
            if model == m.Material and not self.staff:
                q=q.filter(archived=False)
            if model == m.Progress:
                q = q.filter(student__in=self.students)
            return q
        if model == m.GradeHistory:
            return q.filter(grade__in=self.visible(m.Grade))
        if model == m.Submission:
            q = q.filter(assignment__in=self.visible(m.Assignment))
            return q if self.staff else q.filter(student=self.user)
        if model == m.Note and not self.staff:
            return q.none()
        q = q.filter(group__in=self.groups)
        if not self.staff:
            if model == m.Announcement:
                q=q.filter(Q(student=None)|Q(student=self.user),published=True)
            if model == m.Assignment:
                q=q.filter(Q(opens=None)|Q(opens__lte=timezone.now()))
                q = q.filter(Q(student=None) | Q(student=self.user))
            if model in (m.Grade, m.Attendance):
                q = q.filter(student=self.user)
        return q
