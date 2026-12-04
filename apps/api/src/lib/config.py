from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
  app_name: str = "OpenData API"
  env: Literal["DEV", "PROD", "TEST"] = "PROD"
  data_dir: Path
  public_only_verified: bool = True
  duckdb_threads: int = Field(default=2, ge=1, le=32)
  duckdb_memory_limit: str = Field(default="256MB", pattern=r"^[1-9][0-9]*\s*(KB|MB|GB|TB|KiB|MiB|GiB|TiB)$")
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
