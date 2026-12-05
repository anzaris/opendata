import type { APIRoute } from 'astro';
import { site as project } from '../lib/site';

export const GET: APIRoute = ({ site }) => {
  const url = (path: string) => new URL(path, site).href;
  return new Response(`# OpenData

> An independent, open-source Anzaris initiative providing structured, read-only access to Moroccan public datasets originally published via data.gov.ma, an initiative of the Digital Development Agency (ADD).

The website is available in English, French and Arabic. API documentation is in English. Dataset content retains its original language. The project is not an official ADD service. Consult individual dataset metadata for publisher, source, licensing and legal notices.

## API

- [API reference](${url('/docs')}): interactive documentation.
- [OpenAPI specification](${url('/api/v1/openapi.json')}): machine-readable API contract.
- [Dataset catalogue](${url('/api/v1/datasets')}): current datasets and metadata. Use the API contract for query and download routes.

## Website

- [Home](${url('/')}): project overview.
- [Explore datasets](${url('/datasets/')}): catalogue and dataset explorer.
- [About and governance](${url('/about/')}): purpose, attribution and contributions.
- [French](${url('/fr/')}): French website.
- [Arabic](${url('/ar/')}): Arabic website.

## Sources and contributions

- [Original data portal](${project.source}): source of public datasets.
- [Source code](${project.repository}): implementation and contribution information.
- [Issues](${project.repository}/issues): report problems and suggest improvements.
`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
