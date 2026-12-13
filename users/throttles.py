from hashlib import sha256

from rest_framework.throttling import SimpleRateThrottle


class SchoolThrottle(SimpleRateThrottle):
    def get_cache_key(self, request, view):
        return "school:" + self.get_ident(request)

    scope = "school"


class AccountThrottle(SimpleRateThrottle):
    scope = "account"

    def get_cache_key(self, request, view):
        data = request.data
        username = data.get("username", "") if isinstance(data, dict) else ""
        key = f"{self.get_ident(request)}:{str(username).strip().casefold()}"
        return "account:" + sha256(key.encode()).hexdigest()
