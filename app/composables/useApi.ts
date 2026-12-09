import { FetchError, type FetchOptions } from 'ofetch'
import type { Changes } from '#shared/models'

/** What a write endpoint answers: the record, and everything that changed with it. */
export interface Mutation<T> {
  data: T
  changes: Changes
}

/** Error code from the API (`data.code`), e.g. "too-much", or "network" when the server can't be reached. */
export function apiErrorCode(err: unknown): string {
  if (err instanceof FetchError) return (err.data as { code?: string } | undefined)?.code ?? (err.response ? 'invalid' : 'network')
  return 'invalid'
}

/**
 * Same-origin JSON client for our own API (server/api). A 401 sends the user back to the login page.
 * Typed loosely on purpose: callers state the result type, which keeps type checking fast.
 */
type ApiFetch = <T = unknown>(path: string, options?: FetchOptions<'json'>) => Promise<T>

export const api: ApiFetch = $fetch.create({
  baseURL: '/api',
  credentials: 'same-origin',
  onResponseError({ response, request }) {
    // Session expired mid-use: a fresh load lands on the login page (no Nuxt context needed here).
    if (response.status === 401 && !String(request).includes('/auth/') && location.pathname !== '/login') {
      location.assign(`/login?next=${encodeURIComponent(location.pathname + location.search)}`)
    }
  },
}) as ApiFetch
