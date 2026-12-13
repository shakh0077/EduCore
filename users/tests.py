from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient


from .models import Classroom, Enrollment


class AuthTests(TestCase):
    credentials = {'username': 'testaccount', 'password': 'Amazing-$33201!'}
    data = {**credentials, 'email': 'test@example.org'}

    def setUp(self):
        cache.clear()
        self.room = Classroom.objects.create(name='7-A')
        self.data = dict(self.data, invite_code=self.room.code)
        self.client = APIClient(enforce_csrf_checks=True)
        self.assertEqual(self.post('register', self.data).status_code, 201)

    def post(self, path, data=None, **headers):
        return self.client.post('/api/' + path + '/', data or {}, format='json', **headers)

    def test_validation(self):
        self.assertEqual(self.post('register', self.data).status_code, 400)
        weak = dict(self.data, username='other', password='123')
        self.assertIn('password', self.post('register', weak).json())
        self.assertEqual(self.post('login', dict(self.credentials, password='bad')).status_code, 401)

    def test_tokens(self):
        self.assertEqual(self.client.get('/api/profile/').status_code, 401)
        tokens = self.post('login', self.credentials).json()
        profile = self.client.get('/api/profile/', HTTP_AUTHORIZATION='Bearer ' + tokens['access'])
        self.assertEqual(profile.json(), {'username': 'testaccount', 'email': self.data['email'], 'classroom': '7-A'})
        new = self.post('refresh', tokens).json()
        self.assertEqual(self.post('refresh', tokens).status_code, 401)
        self.assertEqual(self.post('logout', new).status_code, 204)
        self.assertEqual(self.post('refresh', new).status_code, 401)

    def test_browser(self):
        self.assertContains(self.client.get('/'), 'Kalit')
        headers = {'HTTP_X_CSRFTOKEN': self.client.cookies['csrftoken'].value}
        self.assertEqual(self.post('browser/login', self.credentials).status_code, 403)
        login = self.post('browser/login', self.credentials, **headers)
        self.assertEqual(list(login.json()), ['access'])
        self.assertTrue(login.cookies['refresh']['httponly'])
        self.assertEqual(self.post('browser/refresh').status_code, 403)
        refreshed = self.post('browser/refresh', **headers)
        self.assertIn('access', refreshed.json())
        token = refreshed.cookies['refresh'].value
        self.assertEqual(self.post('browser/logout', **headers).status_code, 204)
        self.assertEqual(self.post('refresh', {'refresh': token}).status_code, 401)

    def test_invitation(self):
        other = dict(self.credentials, username='second')
        for code in ('', '000000000000'):
            self.assertEqual(self.post('register', dict(other, invite_code=code)).status_code, 400)
        self.room.accepting = False
        self.room.save()
        self.assertEqual(self.post('register', dict(other, invite_code=self.room.code)).status_code, 400)
        self.assertEqual(Enrollment.objects.count(), 1)
        self.assertEqual(self.post('login', self.credentials).status_code, 200)

    def test_other_class(self):
        room = Classroom.objects.create(name='8-B')
        other = dict(self.credentials, username='second')
        self.assertEqual(self.post('register', dict(other, invite_code=room.code.lower())).status_code, 201)
        token = self.post('login', other).json()['access']
        profile = self.client.get('/api/profile/', HTTP_AUTHORIZATION='Bearer ' + token)
        self.assertEqual(profile.json(), {'username': 'second', 'classroom': '8-B', 'email': ''})

    @override_settings(PASSWORD_HASHERS=['django.contrib.auth.hashers.MD5PasswordHasher'])
    def test_shared_network(self):
        for index in range(35):
            student = dict(self.credentials, username=f'pupil{index}')
            self.assertEqual(self.post('register', dict(student, invite_code=self.room.code)).status_code, 201)
            self.assertEqual(self.post('login', student).status_code, 200)
        self.assertEqual(self.room.enrollment_set.count(), 36)

class BootstrapTests(TestCase):
    def test_bootstrap_once(self):
        import secrets
        from unittest.mock import patch
        from django.contrib.auth.models import User
        from django.core.management import call_command

        with patch.dict('os.environ', INITIAL_ADMIN_PASSWORD=secrets.token_urlsafe(32)):
            call_command('bootstrap_school')
            admin = User.objects.get(is_superuser=True)
            admin.set_unusable_password()
            admin.save()
            call_command('bootstrap_school')
            admin.refresh_from_db()
            self.assertFalse(admin.has_usable_password())
            self.assertEqual(Classroom.objects.count(), 1)
