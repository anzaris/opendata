import logging
from typing import Any

import duckdb
from fastapi import HTTPException

from src.lib.decorators import query
from src.lib.schemas import Dataset
from src.lib.utils import clean, ident, python_type

log = logging.getLogger(__name__)
OPS = {'eq': '=', 'ne': '<>', 'gt': '>', 'gte': '>=', 'lt': '<', 'lte': '<='}


@query
def get_table_data(
  con, ds: Dataset, page: int, page_size: int,
  q: str | None = None, filters: list[str] | None = None,
  sort: str | None = None, order: str = 'asc',
) -> tuple[int, list[dict[str, Any]]]:
  """Read a bounded page using allowlisted columns and bound values."""
  filters = filters or []
  if len(filters) > 12:
    raise HTTPException(422, 'At most 12 filters per request.')
  if order not in {'asc', 'desc'} or not 1 <= page_size <= 500 or page < 1:
    raise HTTPException(422, 'Invalid pagination or sort order.')
  cols = ds.columns
  conditions = []
  args: list[Any] = [str(ds.path)]
  for item in filters:
    pieces = item.split(':', 2)
    if len(pieces) < 2 or pieces[0] not in cols:
      raise HTTPException(422, 'Filter must be column:operator:value using a known column.')
    name, op = pieces[:2]
    val = pieces[2] if len(pieces) == 3 else None
    col, typ = ident(name), cols[name].type
    if op in {'isnull', 'notnull'}:
      if val not in (None, ''):
        raise HTTPException(422, 'Null operators take no value.')
      conditions.append(f'{col} IS ' + ('NOT NULL' if op == 'notnull' else 'NULL'))
      continue
    if val is None or len(val) > 500:
      raise HTTPException(422, 'Filter value missing or too long.')
    if op == 'contains':
      conditions.append(f'contains(lower(CAST({col} AS VARCHAR)), lower(?))')
    elif op in OPS:
      if python_type(typ) is Any or typ.endswith('[]'):
        raise HTTPException(422, 'Comparison requires a scalar column.')
      # Type is from DuckDB's trusted schema, never from request parameters.
      conditions.append(f'{col} {OPS[op]} CAST(? AS {typ})')
    else:
      raise HTTPException(422, 'Unsupported filter operator.')
    args.append(val)
  if q:
    text_cols = [ident(c.name) for c in cols.values()
           if c.type.upper().startswith(('VARCHAR', 'CHAR'))]
    if text_cols:
      conditions.append('(' + ' OR '.join(f'contains(lower({col}), lower(?))' for col in text_cols) + ')')
      args.extend([q] * len(text_cols))
    else:
      conditions.append('FALSE')
  if sort is not None and sort not in cols:
    raise HTTPException(422, 'Unknown sort column.')
  where = ' WHERE ' + ' AND '.join(conditions) if conditions else ''
  ordering = ''
  if sort:
    ordering = f' ORDER BY {ident(sort)} {order.upper()} NULLS LAST'
    if 'id' in cols and sort != 'id':
      ordering += ', "id" ASC NULLS LAST'
  try:
    total = (con.execute('SELECT count(*) FROM read_parquet(?)' + where, args).fetchone()[0]
         if conditions else ds.meta.row_count)
    cursor = con.execute('SELECT * FROM read_parquet(?)' + where + ordering + ' LIMIT ? OFFSET ?', args + [page_size, (page - 1) * page_size])
    names = [column[0] for column in cursor.description]
    rows = [dict(zip(names, map(clean, row))) for row in cursor.fetchall()]
  except (duckdb.ConversionException, duckdb.BinderException,
      duckdb.InvalidInputException, duckdb.NotImplementedException):
    raise HTTPException(422, 'Invalid filter value, column type, or sort operation.') from None
  except duckdb.Error:
    log.exception('Query failed for %s', ds.meta.id)
    raise HTTPException(503, 'Dataset temporarily unavailable.') from None
  return total, rows


def get_table_schema(ds: Dataset):
  return ds.meta.columns


def get_row_by_id(ds: Dataset, id: str):
  _, rows = get_table_data(ds, 1, 2, filters=['id:eq:' + id])
  if not rows:
    raise HTTPException(404, 'Record not found.')
  if len(rows) > 1:
    raise HTTPException(409, 'ID is not unique.')
  return rows[0]
