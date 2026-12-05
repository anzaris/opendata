import { ApiError, InvalidResponseError } from './api';
import type { Messages } from './i18n/messages';

export function describeApiError(error: unknown, m: Messages, context: 'catalogue' | 'dataset' | 'query' = 'catalogue') {
  if (error instanceof ApiError) {
    if (error.status === 404 && context !== 'catalogue') return { message: m.notFound, retry: false };
    if (error.status >= 500) return { message: m.serviceUnavailable, retry: true };
    if (error.status === 429) return { message: m.rateLimited, retry: true };
    if (context === 'query' && [400, 422].includes(error.status)) return { message: m.queryError, retry: false };
  }
  if (error instanceof InvalidResponseError) return { message: m.invalidResponse, retry: true };
  if (error instanceof DOMException && error.name === 'TimeoutError') return { message: m.requestTimeout, retry: true };
  return { message: m.apiError, retry: true };
}
