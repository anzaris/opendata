from fastapi import APIRouter
from pydantic import BaseModel

from src.lib.decorators import graceful
from src.lib.queries import get_table_schema
from src.lib.schemas import Column, Dataset, Metadata
from src.lib.utils import get_allowed_tables


class CatalogResponse(BaseModel):
  datasets: list[Metadata]
  total: int


class ColumnsResponse(BaseModel):
  table: str
  columns: list[str]


class LegacyMetadata(BaseModel):
  table: str
  num_columns: int
  num_rows: int
  columns: list[str]


def create_router(datasets: dict[str, Dataset]):
  router = APIRouter()

  @router.get('/tables', tags=['Tables'], response_model=list[str])
  def get_tables():
    return sorted(get_allowed_tables(datasets))

  @router.get('/datasets', tags=['Tables'], response_model=CatalogResponse)
  def get_catalog():
    return CatalogResponse(datasets=[d.meta for d in datasets.values()], total=len(datasets))

  def register(ds: Dataset):
    slug = ds.meta.id
    tags = [slug]

    @router.get(f'/datasets/{slug}', tags=tags, operation_id=f'{slug}_metadata', response_model=Metadata)
    @graceful('Error fetching dataset metadata')
    def get_dataset_metadata():
      return ds.meta

    @router.get(f'/tables/{slug}/schema', tags=tags, operation_id=f'{slug}_schema', response_model=dict[str, list[Column]])
    def get_my_table_schema():
      return {slug: get_table_schema(ds)}

    @router.get(f'/tables/{slug}/cols', tags=tags, operation_id=f'{slug}_columns', response_model=ColumnsResponse)
    def get_table_columns():
      return {'table': slug, 'columns': list(ds.columns)}

    @router.get(f'/tables/{slug}/metadata', tags=tags, operation_id=f'{slug}_legacy_metadata', response_model=LegacyMetadata)
    def get_table_metadata():
      return {'table': slug, 'num_columns': len(ds.columns),
          'num_rows': ds.meta.row_count, 'columns': list(ds.columns)}

  for ds in datasets.values():
    register(ds)
  return router
