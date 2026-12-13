from django.db import migrations


def migrate_users(apps, schema_editor):
    User = apps.get_model('auth', 'User')
    Profile = apps.get_model('users', 'Profile')
    db = schema_editor.connection.alias
    for user in User.objects.using(db).all().iterator():
        Profile.objects.using(db).get_or_create(user=user)


class Migration(migrations.Migration):
    dependencies = [('users', '0002_asset_scale_remove_classroom_accepting_and_more')]
    operations = [migrations.RunPython(migrate_users, migrations.RunPython.noop)]

