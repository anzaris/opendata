import inspect
import logging
from functools import wraps
from typing import Callable, TypeVar

from fastapi import HTTPException

from src.lib.config import ctx
from src.lib.db import get_connection

T = TypeVar("T")
logger = logging.getLogger(__name__)


def query(func: Callable[..., T]) -> Callable[..., T]:
  # Inject a short-lived DuckDB connection into an internal sync function
  @wraps(func)
  def wrapper(*args, **kwargs):
    with get_connection() as conn:
      return func(conn, *args, **kwargs)
  return wrapper


def graceful(error_message: str = "Internal server error"):
  # Preserve intentional HTTP errors and log unexpected failures
  def decorator(func):
    def handle():
      logger.exception(error_message)
      if ctx.is_prod:
        raise HTTPException(500, detail=error_message) from None

    if inspect.iscoroutinefunction(func):
      @wraps(func)
      async def async_wrapper(*args, **kwargs):
        try:
          return await func(*args, **kwargs)
        except HTTPException:
          raise
        except Exception:
          handle()
          raise
      return async_wrapper

    @wraps(func)
    def sync_wrapper(*args, **kwargs):
      try:
        return func(*args, **kwargs)
      except HTTPException:
        raise
      except Exception:
        handle()
        raise
    return sync_wrapper
  return decorator
