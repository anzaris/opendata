import logging
from contextlib import contextmanager
from tempfile import TemporaryDirectory
from threading import BoundedSemaphore, Event, Thread
from time import monotonic

import duckdb

from src.lib.config import ctx

logger = logging.getLogger(__name__)
query_slots = BoundedSemaphore(ctx.max_concurrent_queries)


class QueryBusyError(Exception):
  pass


class QueryTimeoutError(Exception):
  pass


@contextmanager
def get_connection():
  # Isolated engine with bounded spill storage; never writes to DATA_DIR
  with TemporaryDirectory(prefix="opendata-duckdb-") as temp_dir:
    conn = duckdb.connect(":memory:", config={
      "threads": str(ctx.duckdb_threads),
      "memory_limit": ctx.duckdb_memory_limit,
      "temp_directory": temp_dir,
      "max_temp_directory_size": ctx.duckdb_temp_limit,
      "preserve_insertion_order": "true",
      "autoinstall_known_extensions": "false",
      "autoload_known_extensions": "false",
    })
    try:
      yield conn
    finally:
      conn.close()


@contextmanager
def query_connection():
  """Limit concurrent query work and interrupt overdue DuckDB operations."""
  if not query_slots.acquire(blocking=False):
    raise QueryBusyError()

  try:
    with get_connection() as conn:
      finished = Event()
      deadline = monotonic() + ctx.query_timeout_seconds

      def interrupt_at_deadline():
        if finished.wait(max(0, deadline - monotonic())):
          return

        # Repeat until the owner exits: an interrupt between count and fetch
        # must not let the following statement escape the shared deadline.
        while not finished.is_set():
          try:
            conn.interrupt()
          except duckdb.Error:
            logger.exception("Could not interrupt an overdue DuckDB query")
            return
          finished.wait(0.05)

      watchdog = Thread(target=interrupt_at_deadline, daemon=True)
      watchdog.start()
      try:
        yield conn
      except Exception as exc:
        if monotonic() >= deadline:
          raise QueryTimeoutError() from exc
        raise
      else:
        if monotonic() >= deadline:
          raise QueryTimeoutError()
      finally:
        # Never close a connection while its watchdog could still interrupt it.
        finished.set()
        watchdog.join()
  finally:
    query_slots.release()
