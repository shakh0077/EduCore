from django.core.management.base import BaseCommand
from users.models import Profile
from users.reports import remind
from users.permissions import Scope

class Command(BaseCommand):
    help="Create each due-soon reminder at most once."
    def handle(self,**options):
        for profile in Profile.objects.select_related('user').filter(teacher=False,archived=False,user__is_active=True,user__is_superuser=False).iterator():
            remind(Scope(profile.user))

