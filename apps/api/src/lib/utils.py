import base64
import json
import math
import re
from datetime import date, datetime, time
from decimal import Decimal
from pathlib import Path
from typing import Any
from uuid import UUID

from fastapi import HTTPException
from src.lib.db import get_connection
from src.lib.schemas import Column, Dataset, Metadata

SLUG = re.compile(r'^[a-z0-9][a-z0-9_-]{0,79}$')

def ident(name: str) -> str:
  return '"' + name.replace('"', '""') + '"'

def python_type(sql: str):
  t = sql.upper()
  if t.endswith('[]'): return list[python_type(t[:-2]) | None]
  if t.startswith(('STRUCT(', 'MAP(', 'UNION(', 'ARRAY(')) or re.search(r'\[\d+\]$',t): return Any
  if t in {'TINYINT','SMALLINT','INTEGER','BIGINT','HUGEINT','UTINYINT','USMALLINT','UINTEGER','UBIGINT','UHUGEINT'}: return int
  if t in {'FLOAT','DOUBLE','REAL'}: return float
  if t.startswith('DECIMAL'): return str  # exact decimal representation, not a lossy float
  if t == 'BOOLEAN': return bool
  if t == 'DATE': return date
  if t.startswith('TIMESTAMP'): return datetime
  if t.startswith('TIME'): return time
  if t in {'VARCHAR','CHAR','UUID','BLOB','JSON','INTERVAL','BIT'} or t.startswith('ENUM('): return str
  return Any

def clean(v: Any):
  if isinstance(v,float) and not math.isfinite(v): return None
  if isinstance(v, (Decimal, UUID)): return str(v)
  if isinstance(v,bytes): return base64.b64encode(v).decode('ascii')
  if isinstance(v,dict): return {str(k):clean(x) for k,x in v.items()}
  if isinstance(v,(list,tuple)): return [clean(x) for x in v]
  if isinstance(v,(date,datetime,time,int,float,bool,str)) or v is None: return v
  return str(v)

def load_catalog(
  root: Path,
  verified_only: bool = False,
  *,
  allow_missing: bool = False,
) -> dict[str, Dataset]:
  if allow_missing and not root.exists():
    return {}

  root = root.resolve(strict=True)

  if not root.is_dir():
    raise ValueError("DATA_DIR must be a directory")

  catalog = root / "catalog.json"

  if allow_missing and not catalog.exists():
    return {}

  manifest = json.loads(catalog.read_text(encoding="utf-8"))
  datasets: dict[str, Dataset] = {}
  seen: set[str] = set()
  with get_connection() as con:
    for item in manifest['datasets']:
      slug = item['id']
      if not SLUG.fullmatch(slug) or slug in seen: raise ValueError(f'Invalid or duplicate dataset id: {slug}')
      seen.add(slug)
      if item.get('license_status') == 'test_only' and verified_only: continue
      if verified_only and item.get('license_status') != 'verified': continue
      if verified_only and (not item.get('publisher') or not item.get('license_url') or not item.get('original_resource_urls')): raise ValueError(f'Missing verified attribution for {slug}')
      path = (root/item['file']).resolve(strict=True)
      if not path.is_relative_to(root) or path.suffix.lower() != '.parquet' or not path.is_file() or any(c in str(path) for c in '*?['): raise ValueError(f'Invalid Parquet path: {slug}')
      descriptions = item.get('column_descriptions',{})
      schema = con.execute('DESCRIBE SELECT * FROM read_parquet(?)',[str(path)]).fetchall()
      columns = [Column(name=r[0],type=r[1],nullable=r[2]!='NO',description=descriptions.get(r[0])) for r in schema]
      if len({c.name.casefold() for c in columns}) != len(columns):
        raise ValueError(f'Duplicate column names in {slug}')
      count = con.execute('SELECT count(*) FROM read_parquet(?)',[str(path)]).fetchone()[0]
      if 'row_count' in item and item['row_count'] != count: raise ValueError(f'Row count mismatch for {slug}')
      values = dict(item, row_count=count, columns=columns, snapshot=manifest['snapshot'], data_url=f'/api/v1/data/{slug}', download_url=f'/api/v1/data/{slug}/download')
      datasets[slug] = Dataset(Metadata.model_validate(values), path)
  return datasets


def get_allowed_tables(datasets: dict[str, Dataset]) -> set[str]:
  return set(datasets)


def check_whitelist(table_name: str, datasets: dict[str, Dataset]) -> Dataset:
  if table_name not in datasets:
    raise HTTPException(404, detail=f"Table '{table_name}' is not available")
  return datasets[table_name]
