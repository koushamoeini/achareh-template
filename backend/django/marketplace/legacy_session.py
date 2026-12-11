import json
from urllib.error import URLError
from urllib.request import HTTPRedirectHandler, Request, build_opener
from uuid import UUID

from django.conf import settings


class SessionServiceUnavailable(Exception):
    pass


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def user_from_session(request):
    cookie = request.headers.get("Cookie")
    if not cookie:
        return None
    lookup = Request(
        settings.LEGACY_AUTH_ORIGIN.rstrip("/") + "/api/auth/me",
        headers={"Cookie": cookie, "Accept": "application/json"},
    )
    try:
        with build_opener(NoRedirect()).open(lookup, timeout=3) as response:
            user = json.load(response)["user"]
        if user:
            UUID(user["id"])
        return user
    except (URLError, OSError, ValueError, KeyError, TypeError) as error:
        raise SessionServiceUnavailable from error


def account_from_session(request):
    user = user_from_session(request)
    if user and (user.get("admin") or user.get("support")):
        raise StaffAccount()
    return str(UUID(user["id"])) if user else None


class StaffAccount(Exception):
    pass
