from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


SIZE_PATTERN = r"^[1-9][0-9]*\s*(KB|MB|GB|TB|KiB|MiB|GiB|TiB)$"


class Settings(BaseSettings):
  app_name: str = "OpenData API"
  env: Literal["DEV", "PROD", "TEST"] = "PROD"
  data_dir: Path
  public_only_verified: bool = True
  duckdb_threads: int = Field(default=2, ge=1, le=32)
  duckdb_memory_limit: str = Field(default="256MB", pattern=SIZE_PATTERN)
  duckdb_temp_limit: str = Field(default="512MB", pattern=SIZE_PATTERN)
  query_timeout_seconds: float = Field(default=15, gt=0, le=300)
  max_concurrent_queries: int = Field(default=2, ge=1, le=32)
  model_config = SettingsConfigDict(extra="ignore")

  # Convenience property
  @property
  def is_prod(self) -> bool:
    return self.env == "PROD"


@lru_cache
def get_settings() -> Settings:
  # Singleton settings object. Will raise ValidationError at startup if any required variable is missing.
  return Settings()


ctx = get_settings()
