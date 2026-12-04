from contextlib import contextmanager

import duckdb

from src.lib.config import ctx


@contextmanager
def get_connection():
  # Isolated in-memory query engine, no persistent DuckDB database
  conn = duckdb.connect(":memory:", config={
    "threads": str(ctx.duckdb_threads),
    "memory_limit": ctx.duckdb_memory_limit,
    "preserve_insertion_order": "true",
    "autoinstall_known_extensions": "false",
    "autoload_known_extensions": "false",
  })
  try:
    yield conn
  finally:
    conn.close()
