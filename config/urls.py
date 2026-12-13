from django.contrib import admin
from django.urls import path
from django.views.generic import TemplateView

from users import views

urlpatterns = [
    path('admin/', admin.site.urls),
    path('', TemplateView.as_view(template_name='users/index.html')),
    path('api/register/', views.Register.as_view()),
    path('api/profile/', views.Profile.as_view()),
]

for action in ('login', 'refresh', 'logout'):
    urlpatterns += [
        path(f'api/{action}/', views.Tokens.as_view(action=action)),
        path(f'api/browser/{action}/', views.BrowserTokens.as_view(action=action)),
    ]
