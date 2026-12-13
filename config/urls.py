from django.contrib import admin
from django.urls import include, path, re_path
from django.http import FileResponse
from django.conf import settings
from django.views.decorators.cache import never_cache
from django.views.generic import TemplateView
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from rest_framework.routers import SimpleRouter

from users import bulk, reminders, accounts, assets, learning, reports, views, timetable

router = SimpleRouter()
router.register("schedule", timetable.Timetable, basename="schedule")
router.register("subjects", timetable.Subjects, basename="subjects")
router.register("students", accounts.People, basename="students")
router.register("teachers", accounts.Teachers, basename="teachers")
for name, model in learning.MODULES.items():
    handler={"notifications":bulk.Inbox,"submissions":bulk.Reviews}.get(name,learning.endpoint(model))
    router.register(name, handler, basename=name)
for alias,key in [("settings","scale"),("grade-history","history"),("gradebook","grades")]:
    router.register(alias,learning.endpoint(learning.MODULES[key]),basename=alias)

def worker(request):
    return FileResponse((settings.BASE_DIR / "users/static/users/service-worker.js").open("rb"), content_type="text/javascript", headers={"Cache-Control":"no-cache"})

shell = never_cache(TemplateView.as_view(template_name="users/index.html"))
urlpatterns = [
    path("sw.js",worker),
    path("favicon.ico", lambda request: FileResponse((settings.BASE_DIR / "users/static/users/favicon.ico").open("rb"),content_type="image/x-icon")),
    re_path(r"^(?:login|change-password|admin/[a-z-]+(?:/[0-9]+)?)$",shell),
    path("api/auth/me/",accounts.Me.as_view()),
    path("admin/", admin.site.urls),
    path("", never_cache(TemplateView.as_view(template_name="users/index.html"))),
    path("api/enrollments/",bulk.Enrollments.as_view()),
    path("api/attendance/bulk/",bulk.Bulk.as_view()),
    path("api/grades/bulk/",bulk.Bulk.as_view(grading=True)),
    path("api/attendance/statistics/",bulk.AttendanceStats.as_view()),
    path("api/reports/export/",reports.Report.as_view(export=True)),
    path("api/", include(router.urls)),
    path("api/auth/profile/", accounts.Me.as_view()),
    path("api/auth/change-password/", accounts.Password.as_view()),
    path("api/auth/lesson-sms/", reminders.Preferences.as_view()),
    path("api/dashboard/", reports.Dashboard.as_view()),
    path("api/reports/", reports.Report.as_view()),
    path("api/files/<int:pk>/", assets.Download.as_view()),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema")),
]
for action in ("login", "refresh", "logout"):
    urlpatterns += [
        path(f"api/auth/{action}/", views.Tokens.as_view(action=action)),
        path(f"api/browser/{action}/", views.BrowserTokens.as_view(action=action)),
    ]

urlpatterns += [re_path(r"^(?!api/|admin/|static/).*",shell)]
