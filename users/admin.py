from django.contrib import admin

from .models import Classroom, Enrollment, new_code


@admin.register(Classroom)
class ClassroomAdmin(admin.ModelAdmin):
    list_display = ('name', 'code', 'accepting')
    list_editable = ('accepting',)
    readonly_fields = ('code',)
    actions = ['rotate']

    @admin.action(description="Tanlangan sinflarga yangi kod berish")
    def rotate(self, request, queryset):
        for classroom in queryset:
            classroom.code = new_code()
            classroom.save(update_fields=['code'])


@admin.register(Enrollment)
class EnrollmentAdmin(admin.ModelAdmin):
    list_display = ('student', 'classroom')
    list_filter = ('classroom',)
    search_fields = ('student__username',)
    autocomplete_fields = ('student',)
