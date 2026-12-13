from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from rest_framework import serializers


from .models import Classroom, Enrollment


class RegisterSerializer(serializers.ModelSerializer):
    invite_code = serializers.CharField(write_only=True, max_length=12)
    classroom = serializers.CharField(source='enrollment.classroom.name', read_only=True, default=None)
    password = serializers.CharField(write_only=True, trim_whitespace=False, max_length=256)

    class Meta:
        model = User
        fields = ['username', 'email', 'password', 'invite_code', 'classroom']
        extra_kwargs = {'email': {'required': False, 'allow_blank': True}}

    def to_internal_value(self, data):
        if isinstance(data, dict):
            code = str(data.get('invite_code', '')).strip().upper()
            if len(code) != 12 or not Classroom.objects.filter(code=code, accepting=True).exists():
                raise serializers.ValidationError({'invite_code': ['Taklif kodi yaroqsiz.']})
        return super().to_internal_value(data)

    def validate_username(self, value):
        return User.normalize_username(value)

    def validate(self, attrs):
        user = User(username=attrs['username'], email=attrs.get('email', ''))
        try:
            validate_password(attrs['password'], user)
        except ValidationError as error:
            raise serializers.ValidationError({'password': error.messages})
        return attrs

    def create(self, validated_data):
        code = validated_data.pop('invite_code').upper()
        classroom = Classroom.objects.select_for_update().filter(code=code, accepting=True).first()
        if not classroom:
            raise serializers.ValidationError({'invite_code': ['Taklif kodi yaroqsiz.']})
        student = User.objects.create_user(**validated_data)
        Enrollment.objects.create(student=student, classroom=classroom)
        return student
