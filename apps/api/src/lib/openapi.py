import hashlib

from fastapi import FastAPI
from fastapi.openapi.utils import get_openapi
from pydantic import BaseModel, ConfigDict, Field, create_model

from src.lib.config import ctx
from src.lib.schemas import Dataset
from src.lib.utils import python_type


class PageBase(BaseModel):
  table: str
  page: int
  page_size: int
  total: int
  next: str | None


class RowBase(BaseModel):
  table: str
  id: str


def build_response_models(ds: Dataset):
  """Build actual response validators and OpenAPI models from Parquet columns."""
  key = hashlib.sha256(ds.meta.id.encode()).hexdigest()[:16]
  fields = {}
  for i, col in enumerate(ds.meta.columns):
    typ = python_type(col.type)
    if col.nullable or typ is float:
      typ = typ | None
    fields[f'field_{i}'] = (typ, Field(..., alias=col.name,
      description=col.description or f'DuckDB type: {col.type}'))
  record = create_model('Record_' + key,
              __config__=ConfigDict(populate_by_name=False), **fields)
  page = create_model('Page_' + key, __base__=PageBase, data=(list[record], ...))
  item = create_model('Item_' + key, __base__=RowBase, data=(record, ...))
  return page, item


def openapi_factory(app: FastAPI):
  # Routes are concrete at runtime; no synthetic path rewriting is needed.
  if app.openapi_schema is None:
    app.openapi_schema = get_openapi(title=ctx.app_name, version=app.version,
      description=app.description, routes=app.routes)
  return app.openapi_schema
