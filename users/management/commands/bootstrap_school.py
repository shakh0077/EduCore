import os

from django.contrib.auth.models import User
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from users.models import Classroom


class Command(BaseCommand):
    help = "Initialize a new school database once."

    @transaction.atomic
    def handle(self, **options):
        password = os.getenv("INITIAL_ADMIN_PASSWORD")
        if not password or User.objects.filter(is_superuser=True).exists():
            return
        if len(password) < 20 or User.objects.exists():
            raise CommandError("Bootstrap requires an empty user table and a long random password.")
        User.objects.create_superuser(username="kalit_admin", password=password)
        Classroom.objects.get_or_create(name="1-guruh")
