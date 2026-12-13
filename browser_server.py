"""Isolated development server for Playwright."""

import os
from tempfile import TemporaryDirectory
from pathlib import Path

os.environ['SMS_OWNER']='owner'
import django
from django.core.management import call_command

os.environ["DJANGO_SETTINGS_MODULE"] = "config.settings"
os.environ["DJANGO_DEBUG"] = "1"
os.environ.pop("DATABASE_URL", None)
from django.conf import settings

with TemporaryDirectory() as tmp:
    settings.DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": str(Path(tmp) / "test.sqlite3"),
        }
    }
    django.setup()
    call_command("migrate", interactive=False, verbosity=0)
    from django.contrib.auth.models import User
    from users.models import Profile

    admin = User.objects.create_superuser(
        username="owner", password=os.environ["TEST_PASS"]
    )
    Profile.objects.create(user=admin)
    call_command("runserver", "127.0.0.1:8237", use_reloader=False, verbosity=0)
