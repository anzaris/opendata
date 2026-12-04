import logging

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from src.lib.config import ctx
from src.lib.middleware import LoggingMiddleware, SecureHeadersMiddleware
from src.lib.openapi import openapi_factory
from src.lib.utils import load_catalog
from src.routes.v1 import create_router

logger = logging.getLogger(__name__)


def create_app() -> FastAPI:
  datasets = load_catalog(ctx.data_dir, ctx.public_only_verified, allow_missing=not ctx.is_prod)
  app = FastAPI(
    title=ctx.app_name,
    version='1.0.0',
    description='Independent read-only API providing structured access to Moroccan open data.',
    docs_url=None if ctx.is_prod else '/docs',
    redoc_url=None if ctx.is_prod else '/redoc',
    openapi_url='/api/v1/openapi.json',
  )
  app.include_router(create_router(datasets), prefix='/api')
  app.openapi = lambda: openapi_factory(app)

  # Existing docs clients can continue using the original OpenAPI URL.
  @app.get('/openapi.json', include_in_schema=False)
  def legacy_openapi():
    return app.openapi()

  @app.exception_handler(Exception)
  async def universal_exception_handler(request: Request, exc: Exception):
    logger.error('Unhandled error in %s', request.url.path, exc_info=exc)
    return JSONResponse(status_code=500, content={'message': 'Internal server error'})

  app.add_middleware(SecureHeadersMiddleware)
  app.add_middleware(LoggingMiddleware)
  app.add_middleware(CORSMiddleware, allow_origins=['*'], allow_credentials=False, allow_methods=['GET', 'HEAD', 'OPTIONS'], allow_headers=['*'])
  return app


app = create_app()
