import logging
from time import perf_counter

from starlette.middleware.base import BaseHTTPMiddleware

logger = logging.getLogger("uvicorn.error")


class SecureHeadersMiddleware(BaseHTTPMiddleware):
  async def dispatch(self, request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    # A frontend/documentation CSP belongs to the service that serves it.
    return response


class LoggingMiddleware(BaseHTTPMiddleware):
  async def dispatch(self, request, call_next):
    start = perf_counter()
    try:
      response = await call_next(request)
    except Exception:
      logger.exception("%s %s failed", request.method, request.url.path)
      raise
    logger.info("%s %s %d %.1fms", request.method, request.url.path, response.status_code, (perf_counter() - start) * 1000)
    return response
