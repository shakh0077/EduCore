from django.contrib import admin

from .models import ActivityLog, Classroom, Enrollment, Profile

admin.site.site_header = "EDUCORE"
admin.site.register([Classroom, Enrollment, Profile, ActivityLog])
