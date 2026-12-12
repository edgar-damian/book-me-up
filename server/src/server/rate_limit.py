"""
Rate limits. Every route gets LOOSE through SlowAPIMiddleware (see main.py). Sensitive routes
add @limiter.limit(STRICT) under their route decorator, which replaces LOOSE for that route.
A limited route needs a `request: Request` parameter, or slowapi fails at import.
"""

from slowapi import Limiter
from slowapi.util import get_remote_address

STRICT = "5/minute"  # signup, login, password reset, anything sensitive
LOOSE = "120/minute"  # everything else

limiter = Limiter(key_func=get_remote_address, default_limits=[LOOSE])
