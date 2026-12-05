from typing import Annotated, Literal
from urllib.parse import urlencode

from fastapi import APIRouter, Path, Query
from fastapi.responses import FileResponse

from src.lib.decorators import graceful
from src.lib.openapi import build_response_models
from src.lib.queries import get_table_data, get_row_by_id
from src.lib.schemas import Dataset


QUERY_ERRORS = {
  429: {'description': 'Gateway rate limit exceeded'},
  503: {'description': 'Query capacity or resources unavailable'},
  504: {'description': 'Query deadline exceeded'},
}


def create_router(datasets: dict[str, Dataset]):
  router = APIRouter(prefix='/data')

  def register(ds: Dataset):
    slug = ds.meta.id
    page_model, item_model = build_response_models(ds)
    columns = ', '.join(ds.columns)
    tags = [slug]

    @router.get(f'/{slug}', tags=tags, operation_id=f'{slug}_list',
          response_model=page_model, responses=QUERY_ERRORS, summary='Query records', description=ds.meta.description)
    @graceful('Error fetching data from the table')
    def get_table(
      page: Annotated[int, Query(ge=1, le=1_000_000)] = 1,
      page_size: Annotated[int, Query(ge=1, le=500)] = 50,
      q: Annotated[str | None, Query(max_length=200, description='Case-insensitive text search')] = None,
      filter: Annotated[list[str] | None, Query(max_length=12, description=f'Repeat column:operator:value. Operators: eq, ne, gt, gte, lt, lte, contains, isnull, notnull. Columns: {columns}')] = None,
      sort: Annotated[str | None, Query(description=f'Sort column: {columns}')] = None,
      order: Literal['asc', 'desc'] = 'asc',
    ):
      total, rows = get_table_data(ds, page, page_size, q, filter or [], sort, order)
      params = [('page', str(page + 1)), ('page_size', str(page_size)), ('order', order)]
      if q:
        params.append(('q', q))
      if sort:
        params.append(('sort', sort))
      params.extend(('filter', f) for f in filter or [])
      return {'table': slug, 'page': page, 'page_size': page_size, 'total': total,
          'next': ds.meta.data_url + '?' + urlencode(params) if page * page_size < total and page < 1_000_000 else None,
          'data': rows}

    @router.get(f'/{slug}/download', tags=tags, operation_id=f'{slug}_download',
          response_class=FileResponse, summary='Download full dataset',
          responses={200: {'description': 'Complete Parquet resource', 'content': {
            'application/vnd.apache.parquet': {'schema': {'type': 'string', 'format': 'binary'}}}}})
    def download():
      return FileResponse(ds.path, media_type='application/vnd.apache.parquet',
                filename=f'{slug}.parquet', headers={
                  'Link': f'</api/v1/datasets/{slug}>; rel="describedby"'})

    if 'id' in ds.columns:
      @router.get(f'/{slug}/{{id}}', tags=tags, operation_id=f'{slug}_row', response_model=item_model, responses=QUERY_ERRORS)
      @graceful('Error fetching row from table')
      def get_table_row(id: Annotated[str, Path(max_length=500)]):
        return {'table': slug, 'id': id, 'data': get_row_by_id(ds, id)}

  for ds in datasets.values():
    register(ds)
  return router
