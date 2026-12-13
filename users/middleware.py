from django.http import HttpResponseForbidden
from django.utils.cache import add_never_cache_headers


def private_pages(get_response):
    def middleware(request):
        if request.path.startswith('/admin/') and request.user.is_authenticated:
            profile = getattr(request.user, 'profile', None)
            if profile and (profile.temporary or profile.archived):
                return HttpResponseForbidden('EDUCORE bosh sahifasida parolni almashtiring.')
        response = get_response(request)
        if request.path.startswith('/api/'):
            add_never_cache_headers(response)
        return response
    return middleware

