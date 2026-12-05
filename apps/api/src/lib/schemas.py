from dataclasses import dataclass
from pathlib import Path
from pydantic import BaseModel, Field

class Column(BaseModel):
  name: str
  type: str
  nullable: bool
  description: str | None = None

class Metadata(BaseModel):
  id: str
  title: str
  description: str = ''
  publisher: str | None = None
  source_url: str | None = None
  original_resource_urls: list[str] = Field(default_factory=list)
  license: str | None = None
  license_url: str | None = None
  license_status: str = 'unverified'
  legal_notices: list[str] = Field(default_factory=list)
  source_table: str | None = None
  source_database: str | None = None
  source_sha256: str | None = None
  sha256: str | None = None
  preview: bool = True
  row_count: int
  columns: list[Column]
  snapshot: str
  data_url: str
  download_url: str

@dataclass(frozen=True)
class Dataset:
  meta: Metadata
  path: Path
  @property
  def columns(self): return {col.name: col for col in self.meta.columns}

