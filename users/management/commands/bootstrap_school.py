import os

from django.contrib.auth.models import User
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from users.models import Profile


class Command(BaseCommand):
    help = "Initialize a new school database once."

    @transaction.atomic
    def handle(self, **options):
        password = os.getenv("INITIAL_ADMIN_PASSWORD")
        if not password or User.objects.filter(is_superuser=True).exists():
            return
        if len(password) < 20 or User.objects.filter(username="edu_admin").exists():
            raise CommandError(
                "Use a unique administrator login and a long random password."
            )
        admin = User.objects.create_superuser(username="edu_admin", password=password)
        Profile.objects.create(user=admin, temporary=True)
