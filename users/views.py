from django.conf import settings
from django.contrib.auth.models import User
from django.db import IntegrityError, transaction
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_protect
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from .throttles import AccountThrottle, SchoolThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import AuthenticationFailed, TokenError
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer, TokenRefreshSerializer
from rest_framework_simplejwt.tokens import RefreshToken

from .serializers import RegisterSerializer


class PublicAuth(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [SchoolThrottle, AccountThrottle]

    def get_authenticate_header(self, request):
        return 'Bearer'


class Register(PublicAuth):
    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                serializer.save()
        except IntegrityError:
            return Response({'username': ['Bu login band.']}, status=400)
        return Response({'message': 'Hisob yaratildi.'}, status=201)


@method_decorator(never_cache, name='dispatch')
class Profile(APIView):
    def get(self, request):
        return Response(RegisterSerializer(request.user).data)


@method_decorator(never_cache, name='dispatch')
class Tokens(PublicAuth):
    action = None
    browser = False
    cookie_path = '/api/browser/'

    def get_throttles(self):
        return super().get_throttles() if self.action == 'login' else []

    def post(self, request):
        if self.action == 'login':
            serializer = TokenObtainPairSerializer(data=request.data)
        else:
            source = request.COOKIES if self.browser else request.data
            raw = source.get('refresh') if isinstance(source, dict) else None
            if self.action == 'logout':
                if isinstance(raw, str) and raw:
                    try:
                        RefreshToken(raw).blacklist()
                    except TokenError:
                        pass
                response = Response(status=204)
                if self.browser:
                    response.delete_cookie('refresh', path=self.cookie_path, samesite='Strict')
                return response
            if not isinstance(raw, str) or not raw:
                return Response({'detail': 'Refresh token kerak.'}, status=401)
            serializer = TokenRefreshSerializer(data={'refresh': raw})

        try:
            serializer.is_valid(raise_exception=True)
        except (TokenError, AuthenticationFailed, User.DoesNotExist):
            return Response({'detail': 'Kirish ma’lumotlari yoki token yaroqsiz.'}, status=401)

        tokens = serializer.validated_data
        if not self.browser:
            return Response(tokens)
        response = Response({'access': tokens['access']})
        response.set_cookie(
            'refresh', tokens['refresh'], path=self.cookie_path,
            max_age=int(settings.SIMPLE_JWT['REFRESH_TOKEN_LIFETIME'].total_seconds()),
            httponly=True, secure=not settings.DEBUG, samesite='Strict',
        )
        return response


@method_decorator(csrf_protect, name='dispatch')
class BrowserTokens(Tokens):
    browser = True

