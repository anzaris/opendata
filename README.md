# OpenData

An independent, open-source initiative by [Anzaris](https://anzaris.com/) to make Morocco's public data easier to discover, access and reuse.

OpenData turns tabular resources published on [data.gov.ma](https://data.gov.ma/), Morocco's national open data portal managed by the Digital Development Agency (ADD), into structured datasets accessible through a free public API. It complements the official portal and is not affiliated with or operated by ADD.

[Website](https://opendata.anzaris.com/) · [Browse datasets](https://opendata.anzaris.com/datasets/) · [API reference](https://opendata.anzaris.com/docs)

## Features

- Read-only REST API with filtering, sorting, search and pagination.
- Dynamic dataset discovery, schemas and OpenAPI documentation.
- Bulk dataset downloads in Apache Parquet format.
- Interactive API reference powered by Scalar.
- Multilingual website in English, French and Arabic, including right-to-left support.
- Dataset metadata, licensing and source attribution.

## Architecture

```mermaid
flowchart LR
    A[data.gov.ma] --> B[External ETL]
    B --> C[Parquet and catalogue]
    C --> D[DuckDB / FastAPI]
    D --> E[Astro website]
    D --> F[Scalar API reference]
```

The data publication pipeline is separate from the deployed applications. The API reads registered datasets from persistent storage, derives schemas from Parquet and serves JSON responses. No standalone database server is required.

| Component | Technology |
| --- | --- |
| Website | Astro, TypeScript, Tailwind CSS |
| API | Python, FastAPI, Pydantic |
| Data | Apache Parquet, DuckDB |
| API reference | Scalar, OpenAPI |
| Tooling | pnpm, uv |
| Deployment | Docker, Nginx, Dokploy / Traefik |

## API

Base URL: `https://opendata.anzaris.com/api/v1`

| Endpoint | Description |
| --- | --- |
| `GET /datasets` | List published datasets and metadata |
| `GET /datasets/{id}` | Retrieve dataset metadata and schema |
| `GET /data/{id}` | Query a dataset |
| `GET /data/{id}/download` | Download the complete Parquet resource |
| `GET /openapi.json` | OpenAPI specification |
| `GET /health` | API availability |

For example, retrieve the catalogue:

```sh
curl https://opendata.anzaris.com/api/v1/datasets
```

Use a dataset identifier returned by the catalogue to query records:

```sh
curl 'https://opendata.anzaris.com/api/v1/data/DATASET_ID?page=1&page_size=10'
```

See the [interactive API reference](https://opendata.anzaris.com/docs) for the available datasets, query parameters and response schemas. Public access is subject to fair-use and resource limits.

## Local development

Requirements: Node.js, pnpm, Python 3.12 and uv. Docker is optional for native development.

Clone the repository and install dependencies:

```sh
git clone https://github.com/avycenna/opendata.git
cd opendata
pnpm install
uv sync --project apps/api
```

Create a `.env` file at the repository root:

```dotenv
ENV=DEV
DATA_DIR=./data
PUBLIC_ONLY_VERIFIED=false
DUCKDB_THREADS=2
DUCKDB_MEMORY_LIMIT=256MB
```

Start both applications from the repository root (in separate terminals):

```sh
pnpm dev:api
pnpm dev:web
```

| Interface | Local URL |
| --- | --- |
| Website | http://localhost:4321 |
| API | http://localhost:8000/api/v1 |
| API reference | http://localhost:8000/docs |

No sample datasets are bundled. Development can run with an empty catalogue; provide your own data to exercise the query endpoints. The verification bypass above is for local development only.

## Data publication

Datasets are prepared outside the application and stored in a directory configured through `DATA_DIR`:

```text
data/
├── catalog.json
└── datasets/
    └── *.parquet
```

The catalogue registers datasets and their relative file paths, together with source, publisher and licence metadata. Only datasets registered in the catalogue are exposed. In production, `PUBLIC_ONLY_VERIFIED=true` restricts publication to datasets marked as verified and carrying the required attribution metadata; the flag does not itself perform legal verification.

Publish a consistent snapshot and restart the API to register updated datasets and regenerate its OpenAPI specification. Data changes do not require rebuilding the website or API images.

## Docker

From the repository root, test the production-style stack:

```sh
docker compose -f compose.local.yaml up --build
```

The local reverse proxy exposes the website, API and documentation at `http://localhost:8080`. Supply a valid catalogue and the referenced Parquet files before starting the production-mode API.

Production uses two independently deployed applications behind a common domain:

| Path | Application | Build context | Port |
| --- | --- | --- | --- |
| `/` | `apps/web/Dockerfile` | Repository root | 80 |
| `/api/*` | `apps/api/Dockerfile` | `apps/api` | 8000 |
| `/docs` and `/docs/*` | API application | Same API image | 8000 |

Mount persistent data storage at `/data` in the API container, preferably read-only. Set `ENV=PROD`, `DATA_DIR=/data` and `PUBLIC_ONLY_VERIFIED=true`. Preserve the original request paths at the reverse proxy. Data must remain independent of the container lifecycle.

## Contributions

Contributions are welcome. Report bugs, suggest improvements or discuss new ideas through [GitHub Issues](https://github.com/avycenna/opendata/issues), or submit a [pull request](https://github.com/avycenna/opendata/pulls).

## Licensing and attribution

Software licensing is governed by the repository's software licence. Published datasets retain their applicable data licences, attribution and legal notices, as documented in their metadata. Third-party assets and geographic data remain subject to their respective licences.

OpenData is an Anzaris initiative. Original data credits belong to the respective publishers and data providers.
