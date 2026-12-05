import logging
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from scalar_fastapi import add_scalar_reference, AgentScalarConfig

from src.lib.config import ctx
from src.lib.middleware import LoggingMiddleware, SecureHeadersMiddleware
from src.lib.openapi import openapi_factory
from src.lib.utils import load_catalog
from src.routes.v1 import create_router

logger = logging.getLogger(__name__)


def create_app() -> FastAPI:
  datasets = load_catalog(
    ctx.data_dir,
    ctx.public_only_verified,
    allow_missing=not ctx.is_prod,
  )

  app = FastAPI(
    title=ctx.app_name,
    version="1.0.0",
    description="Independent read-only API providing structured access to Moroccan open data.",
    docs_url=None,
    redoc_url=None,
    openapi_url="/api/v1/openapi.json",
  )

  app.include_router(create_router(datasets), prefix="/api")
  app.openapi = lambda: openapi_factory(app)

  # Documentation assets
  app.mount(
    "/docs/assets",
    StaticFiles(directory=Path(__file__).with_name("assets")),
    name="docs-assets",
  )

  # Interactive API documentation
  add_scalar_reference(
    app,
    route="/docs",
    theme="default",
    scalar_js_url="/docs/assets/scalar.js",
    scalar_favicon_url="data:,",
    hide_client_button=True,
    show_developer_tools="never",
    with_default_fonts=False,
    telemetry=False,
    agent=AgentScalarConfig(disabled=True),
  )

  @app.get("/openapi.json", include_in_schema=False)
  def legacy_openapi():
    return app.openapi()

  @app.exception_handler(Exception)
  async def universal_exception_handler(request: Request, exc: Exception):
    logger.error("Unhandled error in %s", request.url.path, exc_info=exc)
    return JSONResponse(
      status_code=500,
      content={"message": "Internal server error"},
    )

  app.add_middleware(SecureHeadersMiddleware)
  app.add_middleware(LoggingMiddleware)
  app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["GET", "HEAD", "OPTIONS"],
    allow_headers=["*"],
  )

  return app


app = create_app()
