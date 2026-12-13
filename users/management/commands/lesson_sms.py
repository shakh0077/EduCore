from time import sleep

from django.core.management.base import BaseCommand
from django.db import DatabaseError, close_old_connections
from django.utils import timezone

from users.reminders import dispatch, configured


class Command(BaseCommand):
    help = "Check for lessons starting in ten minutes. Use --watch for continuous operation."

    def add_arguments(self, parser):
        parser.add_argument("--watch", action="store_true")

    def handle(self, **options):
        if not configured():
            self.stdout.write("SMS gateway is not configured. No SMS will be sent.")
        while True:
            close_old_connections()
            try:
                count = dispatch()
                if count:
                    self.stdout.write(f"Accepted by gateway: {count}")
            except DatabaseError:
                if not options["watch"]:
                    raise
                self.stderr.write("Database unavailable. Retrying.")
            if not options["watch"]:
                return
            sleep(max(1, 60 - timezone.now().second))
