import os
import shutil
import sqlite3
import subprocess
from datetime import datetime
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = "Back up the school database to a private directory."

    def add_arguments(self, parser):
        parser.add_argument("--directory", default="backups")

    def handle(self, **options):
        base = Path(options["directory"]).resolve()
        if base.is_relative_to(settings.STATIC_ROOT):
            raise CommandError("Static directory is public.")
        base.mkdir(mode=0o700, parents=True, exist_ok=True)
        db = settings.DATABASES["default"]
        dest = base / datetime.now().strftime("educore-%Y%m%d-%H%M%S-%f")
        if "sqlite" in db["ENGINE"]:
            dest = dest.with_suffix(".sqlite3")
            source = sqlite3.connect(db["NAME"])
            out = sqlite3.connect(dest)
            try:
                source.backup(out)
                if out.execute("pragma integrity_check").fetchone()[0] != "ok":
                    raise CommandError("Backup integrity check failed.")
            finally:
                out.close()
                source.close()
        elif "postgresql" in db["ENGINE"]:
            if not shutil.which("pg_dump"):
                raise CommandError("Install PostgreSQL client tools.")
            dest = dest.with_suffix(".dump")
            env = dict(
                os.environ,
                PGDATABASE=db["NAME"],
                PGUSER=db["USER"],
                PGPASSWORD=db["PASSWORD"],
                PGHOST=db["HOST"],
                PGPORT=str(db.get("PORT") or 5432),
                PGSSLMODE=db.get("OPTIONS", {}).get("sslmode", "prefer"),
            )
            subprocess.run(["pg_dump", "-Fc", "-f", str(dest)], env=env, check=True)
        else:
            raise CommandError("Unsupported database.")
        self.stdout.write(str(dest))
