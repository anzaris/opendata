from fastapi import APIRouter
from pydantic import BaseModel

from src.lib.config import ctx
from src.lib.schemas import Dataset


class Info(BaseModel):
  name: str
  description: str = 'Public read-only API serving Moroccan open data.'
  version: str = '1.0.0'
  endpoints: list[str] = ['/api/v1/tables', '/api/v1/datasets', '/api/v1/metadata']
  openapi: str = '/api/v1/openapi.json'
  source: str = 'https://data.gov.ma/'


def create_router(datasets: dict[str, Dataset]):
  router = APIRouter(tags=['Root'])

  @router.get('', response_model=Info)
  @router.get('/metadata', response_model=Info)
  def get_metadata():
    return Info(name=ctx.app_name)

  @router.get('/health', include_in_schema=False)
  def health():
    return {'status': 'ok', 'datasets': len(datasets)}

  return router
