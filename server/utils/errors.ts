import { ZodError, type ZodType } from 'zod'
import { createError, readBody, type H3Event } from 'h3'

/**
 * Error codes the dashboard understands (see app/composables/useApi.ts).
 * The code travels in `data.code`; the message is for logs only.
 */
export type ApiErrorCode =
  | 'unauthorized'
  | 'forbidden'
  | 'not-found'
  | 'invalid'
  | 'inactive'
  | 'wrong-password'
  | 'username-taken'
  | 'code-taken'
  | 'too-much'
  | 'insufficient'
  | 'locked'
  | 'in-use'
  | 'license'
  | 'too-large'

const STATUS: Record<ApiErrorCode, number> = {
  unauthorized: 401,
  forbidden: 403,
  'not-found': 404,
  invalid: 400,
  inactive: 403,
  'wrong-password': 400,
  'username-taken': 409,
  'code-taken': 409,
  'too-much': 422,
  insufficient: 422,
  locked: 409,
  'in-use': 409,
  // No active subscription (activation pending or expired); data.state says which.
  license: 403,
  'too-large': 413,
}

export function apiError(code: ApiErrorCode, message: string = code, data: Record<string, unknown> = {}) {
  return createError({ statusCode: STATUS[code], statusMessage: message, data: { code, ...data } })
}

/** Reads and validates the JSON body; any schema problem becomes a 400 `invalid` with the issues attached. */
export async function readValid<T>(event: H3Event, schema: ZodType<T>): Promise<T> {
  let raw: unknown
  try {
    raw = (await readBody(event)) ?? {}
  } catch {
    throw apiError('invalid', 'Body is not valid JSON')
  }
  const result = schema.safeParse(raw)
  if (!result.success) throw apiError('invalid', 'Invalid body', { issues: result.error.issues })
  return result.data
}

/** Duplicate-key errors from unique indexes, mapped to a friendly code. */
export function fromMongoError(err: unknown): never {
  if (err instanceof ZodError) throw apiError('invalid', 'Invalid data', { issues: err.issues })
  const e = err as { code?: number; keyPattern?: Record<string, unknown> }
  if (e?.code === 11000) {
    if (e.keyPattern?.username) throw apiError('username-taken')
    if (e.keyPattern?.code) throw apiError('code-taken')
    throw apiError('invalid', 'Duplicate value')
  }
  throw err
}
