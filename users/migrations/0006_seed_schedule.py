from django.db import migrations
from django.utils import timezone


def seed(apps, schema_editor):
    db = schema_editor.connection.alias
    Schedule = apps.get_model("users", "Schedule")
    Subject = apps.get_model("users", "Subject")
    for item in Schedule.objects.using(db).select_related("group").iterator():
        start = timezone.localtime(item.start)
        item.weekday = start.isoweekday()
        item.start_time = start.time()
        item.end_time = timezone.localtime(item.end).time()
        item.teacher_id = item.group.teacher_id
        item.subject, _ = Subject.objects.using(db).get_or_create(name=item.name)
        item.lesson_number = max(1, (start.hour * 60 + start.minute - 540) // 45 + 1)
        item.save(using=db)


class Migration(migrations.Migration):
    dependencies = [("users", "0005_timetable")]
    operations = [migrations.RunPython(seed, migrations.RunPython.noop)]
