from datetime import timedelta

from django.db.models import Sum
from django.http import HttpResponse
from django.utils import timezone
from django.utils.dateparse import parse_date
from drf_spectacular.utils import OpenApiTypes, extend_schema
from openpyxl import Workbook
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from . import models as m
from .permissions import Scope


def percent(total, maximum):
    return round(100 * total / maximum, 2) if maximum else 0


def stats(grades, attendance):
    bonus=grades.filter(kind="Bonus").aggregate(Sum("score"))["score__sum"] or 0
    total, maximum = grades.exclude(kind="Bonus").aggregate(Sum("score"), Sum("maximum")).values()
    total, maximum = total or 0, maximum or 0
    rate = percent(total, maximum)
    scale = m.Scale.objects.get_or_create(pk=1)[0]
    label = (
        "A’lo"
        if rate >= scale.excellent
        else "Yaxshi"
        if rate >= scale.good
        else "Qoniqarli"
        if rate >= scale.passing
        else "Qoniqarsiz"
    )
    return dict(
        score=total,
        maximum=maximum,
        bonus=bonus,percent=rate if maximum else None,
        label=label if maximum else "—",
        attendance=percent(
            attendance.filter(status__in=["present"]+(["late"] if scale.count_late else [])+(["excused"] if scale.count_excused else [])).count(),
            attendance.count(),
        ),
    )


def remind(scope):
    if scope.staff:
        return
    now = timezone.now()
    tasks = scope.visible(m.Assignment).filter(
        due__range=(now, now + timedelta(days=1))
    )
    for task in tasks.exclude(submission__student=scope.user):
        m.Notification.objects.get_or_create(
            user=scope.user,
            reminder=task,
            defaults={"text": f"{task.name} • Muddat tugashiga 24 soatdan kam qoldi"},
        )


class Dashboard(APIView):
    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    def get(self, request):
        scope = Scope(request.user)
        remind(scope)
        data = stats(scope.visible(m.Grade), scope.visible(m.Attendance))
        subs = scope.visible(m.Submission)
        data.update(
            courses=scope.courses.count(),
            groups=scope.groups.count(),
            videos=scope.visible(m.Video).count(),
            submissions=subs.count(),
            pending=subs.filter(status__in=["sent", "review"]).count(),
            completed=scope.visible(m.Progress).filter(completed=True).count(),
        )
        if scope.staff:
            data.update(
                students=scope.students.count(),
                active=scope.students.filter(is_active=True).count(),
            )
        if scope.admin:
            data["teachers"] = m.Profile.objects.filter(teacher=True).count()
        return Response(data)


class Report(APIView):
    export=False
    @extend_schema(responses={200: OpenApiTypes.OBJECT})
    def get(self, request):
        scope = Scope(request.user)
        if not scope.staff:
            raise PermissionDenied()
        qs = request.query_params
        grades, attendance, subs = [
            scope.visible(x) for x in (m.Grade, m.Attendance, m.Submission)
        ]
        users = scope.students
        for key, lookup in [
            ("student", "student_id"),
            ("group", "group_id"),
            ("course", "group__course_id"),
        ]:
            if not qs.get(key):
                continue
            if not qs[key].isdecimal():
                raise ValidationError("Filtr xato.")
            value = int(qs[key])
            grades = grades.filter(**{lookup: value})
            attendance = attendance.filter(**{lookup: value})
            subkey = lookup if key == "student" else "assignment__" + lookup
            subs = subs.filter(**{subkey: value})
            if key == "student":
                users = users.filter(pk=value)
            else:
                rooms = scope.groups.filter(
                    **{("pk" if key == "group" else "course_id"): value}
                )
                users = users.filter(enrollment__classroom__in=rooms).distinct()
        for key, op in [("from", "gte"), ("to", "lte")]:
            if qs.get(key):
                try:
                    date = parse_date(qs[key])
                except ValueError:
                    date = None
                if not date:
                    raise ValidationError("Sana xato.")
                grades = grades.filter(**{"date__" + op: date})
                attendance = attendance.filter(**{"date__" + op: date})
                subs = subs.filter(**{"created__date__" + op: date})
        data = stats(grades, attendance)
        data.update(
            submissions=subs.count(),
            pending=subs.filter(status__in=["sent", "review"]).count(),
        )
        if not self.export and qs.get("export") != "xlsx":
            return Response(data)
        book = Workbook()
        book.remove(book.active)

        def sheet(title, headers, rows):
            ws = book.create_sheet(title)
            ws.append(headers)
            for row in rows:
                ws.append(
                    [
                        (
                            "'" + x
                            if isinstance(x, str) and x.startswith(("=", "+", "-", "@"))
                            else x
                        )
                        for x in row
                    ]
                )
            ws.freeze_panes = "B2"
            ws.auto_filter.ref = ws.dimensions
            for col in ws.columns:
                ws.column_dimensions[col[0].column_letter].width = 23

        sheet(
            "Hisobot",
            [
                "Login",
                "Ism",
                "Jami",
                "Maksimal",
                "Natija %",
                "Davomat %",
                "Yuborildi",
                "Kutilmoqda",
            ],
            (
                (u.username, u.get_full_name(), *row)
                for u in users
                for a in [stats(grades.filter(student=u), attendance.filter(student=u))]
                for row in [
                    (
                        a["score"],
                        a["maximum"],
                        a["percent"],
                        a["attendance"],
                        subs.filter(student=u).count(),
                        subs.filter(student=u, status__in=["sent", "review"]).count(),
                    )
                ]
            ),
        )
        sheet(
            "Ballar",
            ["Login", "Guruh", "Sana", "Ish", "Ball", "Chegara", "Izoh"],
            grades.values_list(
                "student__username",
                "group__name",
                "date",
                "name",
                "score",
                "maximum",
                "feedback",
            ),
        )
        sheet(
            "Davomat",
            ["Login", "Guruh", "Sana", "Dars", "Holat"],
            attendance.values_list(
                "student__username", "group__name", "date", "period", "status"
            ),
        )
        sheet(
            "Topshiriqlar",
            ["Login", "Ish", "Holat", "Kechikdi"],
            subs.values_list("student__username", "assignment__name", "status", "late"),
        )
        response = HttpResponse(
            content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        )
        response["Content-Disposition"] = 'attachment; filename="Educore.xlsx"'
        book.save(response)
        return response
