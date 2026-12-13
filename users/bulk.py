from datetime import timedelta
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers as s
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.decorators import action
from . import models as m
from .permissions import Scope
from .learning import endpoint, notify
from .reports import stats
from .timetable import occurrence,monday

class Row(s.Serializer):
    student=s.IntegerField(min_value=1)
    status=s.ChoiceField(choices=m.Attendance._meta.get_field('status').choices,required=False)
    note=s.CharField(max_length=1000,allow_blank=True,required=False,default='')
    score=s.IntegerField(min_value=0,required=False)
    feedback=s.CharField(max_length=2000,allow_blank=True,required=False,default='')

class Batch(s.Serializer):
    group=s.IntegerField(min_value=1)
    schedule=s.IntegerField(required=False,allow_null=True)
    date=s.DateField()
    period=s.IntegerField(min_value=1,default=1)
    name=s.CharField(max_length=150,required=False)
    maximum=s.IntegerField(min_value=1,max_value=1000000,default=100)
    kind=s.CharField(max_length=60,default="Nazorat ishi")
    pass_percent=s.IntegerField(min_value=0,max_value=100,default=60)
    reason=s.CharField(allow_blank=True,default='')
    rows=Row(many=True,allow_empty=False)

class Bulk(APIView):
    serializer_class=Batch
    grading=False

    @transaction.atomic
    def post(self,request):
        scope=Scope(request.user)
        if not scope.staff:
            raise PermissionDenied()
        form=Batch(data=request.data)
        form.is_valid(raise_exception=True)
        data=form.validated_data
        group=get_object_or_404(scope.groups.select_for_update(),pk=data['group'])
        students={u.pk:u for u in scope.students.filter(enrollment__classroom=group,is_active=True)}
        rows=data['rows']
        ids={row['student'] for row in rows}
        if not ids.issubset(students) or len(ids)!=len(rows):
            raise ValidationError("O‘quvchi takrorlangan yoki sinfga tegishli emas.")
        day=data['date']
        if self.grading:
            if not data.get('name'):
                raise ValidationError("Ish nomini kiriting.")
            test,created=m.Assessment.objects.get_or_create(group=group,date=day,name=data['name'],
                  defaults={k:data[k] for k in ('kind','maximum','pass_percent')})
            if any(getattr(test,k)!=data[k] for k in ('maximum','kind','pass_percent')):
                raise ValidationError("Mavjud ishning mezonlari mos kelmadi.")
        else:
            slot=None
            if data.get('schedule'):
                slot=get_object_or_404(scope.visible(m.Schedule),pk=data['schedule'],group=group,is_active=True)
                if occurrence(slot,monday(day))!=day or slot.lesson_number!=data['period']:
                    raise ValidationError("Dars va sana mos emas.")
            session,_=m.LessonSession.objects.get_or_create(group=group,date=day,period=data['period'])
            if slot:
                if session.schedule_id and session.schedule_id!=slot.id:
                    raise ValidationError("Bu dars raqami boshqa mashg‘ulotda band.")
                session.schedule=slot
                session.save()
        for row in rows:
            student=students[row['student']]
            if self.grading:
                if 'score' not in row or row['score']>test.maximum:
                    raise ValidationError("Ballni tekshiring.")
                grade,new=m.Grade.objects.get_or_create(assessment=test,student=student,
                    defaults=dict(group=group,name=test.name,kind=test.kind,date=day,score=row['score'],maximum=test.maximum,feedback=row['feedback']))
                if not new and grade.score==row['score'] and grade.feedback==row['feedback']:
                    continue
                if not new and not data['reason']:
                    raise ValidationError("Ballni tahrirlash sababini yozing.")
                m.GradeHistory.objects.create(grade=grade,teacher=request.user,old=None if new else grade.score,score=row['score'],reason=data['reason'] or 'Birinchi baho')
                grade.score,grade.feedback=row['score'],row['feedback']
                grade.save()
                notify(grade)
            else:
                if 'status' not in row:
                    raise ValidationError("Davomat holatini tanlang.")
                m.Attendance.objects.update_or_create(group=group,student=student,date=day,period=data['period'],defaults=dict(session=session,note=row['note'],status=row['status']))
        m.ActivityLog.objects.create(user=request.user,text=f"{'Ball' if self.grading else 'Davomat'} • {group.name} • {len(rows)}")
        return Response({'saved':len(rows)})

class AttendanceStats(APIView):
    serializer_class=endpoint(m.Attendance).serializer_class
    def get(self,request):
        query=Scope(request.user).visible(m.Attendance)
        for key in ('student','group'):
            if request.query_params.get(key):
                query=query.filter(**{key:s.IntegerField(min_value=1).run_validation(request.query_params[key])})
        return Response({str(days):stats(m.Grade.objects.none(),query.filter(date__range=(timezone.localdate()-timedelta(days=days-1),timezone.localdate())))['attendance'] for days in [7,30]})

class Enrollments(APIView):
    serializer_class=Row
    def get(self,request):
        scope=Scope(request.user)
        return Response(list(m.Enrollment.objects.filter(student__in=scope.students,classroom__in=scope.groups).values('id','student_id','classroom_id')))
    @transaction.atomic
    def post(self,request):
        if not request.user.is_superuser:
            raise PermissionDenied()
        scope=Scope(request.user)
        student=get_object_or_404(scope.students,pk=s.IntegerField().run_validation(request.data.get('student')))
        group=get_object_or_404(scope.groups,pk=s.IntegerField().run_validation(request.data.get('group')))
        item,created=m.Enrollment.objects.get_or_create(student=student,classroom=group)
        return Response({'id':item.pk},status=201 if created else 200)

class Inbox(endpoint(m.Notification)):
    @action(detail=False, methods=['post'],url_path='read-all')
    def read_all(self,request):
        return Response({'count':self.get_queryset().filter(read=False).update(read=True)})

class Reviews(endpoint(m.Submission)):
    @action(detail=True,methods=['post'])
    def review(self,request,pk=None):
        if request.data.get("status")!="review":
            raise ValidationError("Tekshirish uchun review holatini tanlang.")
        return self.write(request,self.get_object())

    @action(detail=True,methods=['post'],url_path="request-revision")
    def revision(self,request,pk=None):
        if request.data.get("status")!="redo":
            raise ValidationError("Qayta ishlash uchun redo holatini tanlang.")
        return self.write(request,self.get_object())

