from fastapi import APIRouter

from src.lib.schemas import Dataset
from . import root, tables, data


def create_router(datasets: dict[str, Dataset]):
  router = APIRouter()
  router.include_router(root.create_router(datasets), prefix='/v1')
  router.include_router(tables.create_router(datasets), prefix='/v1')
  router.include_router(data.create_router(datasets), prefix='/v1')
  return router
