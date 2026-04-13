/**
 * Error handling module for the GitHub SDK.
 * 
 * All SDK operations return a Result type that makes error handling explicit.
 * Error classes extend a base SdkError class for instanceof checks.
 */

/**
 * Discriminated union result type for operations that may fail.
 * 
 * @example
 * const result = await client.repos.ls('owner/repo', 'path');
 * if (result.ok) {
 *   console.log(result.value.items);
 * } else {
 *   console.error(result.error.message);
 * }
 */
export type Result<T, E extends SdkError> =
  | { ok: true; value: T }
  | { ok: false; error: E };

/**
 * Base error class for all SDK errors.
 * 
 * All error types extend this class, enabling catch-all error handling:
 * @example
 * try {
 *   const result = await client.repos.ls('owner/repo', 'path');
 * } catch (e) {
 *   if (e instanceof SdkError) {
 *     console.log(e.statusCode, e.message);
 *   }
 * }
 */
export class SdkError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number | null,
    public readonly repo?: string
  ) {
    super(message);
    this.name = this.constructor.name;
  }
}

/**
 * Error for resources that were not found (HTTP 404).
 * 
 * @example
 * const result = await client.repos.ls('owner/nonexistent', 'path');
 * if (!result.ok && result.error instanceof NotFoundError) {
 *   console.log('Resource not found');
 * }
 */
export class NotFoundError extends SdkError {
  constructor(message: string, repo?: string) {
    super(message, 404, repo);
  }
}

/**
 * Error for authentication failures (HTTP 401).
 * 
 * Returned when:
 * - Invalid or expired token provided
 * - No token provided for operations that require authentication
 */
export class AuthenticationError extends SdkError {
  constructor(message: string, repo?: string) {
    super(message, 401, repo);
  }
}

/**
 * Error for primary rate limit exceeded (HTTP 403).
 * 
 * GitHub returns this when the primary rate limit (5,000/hour for authenticated)
 * is exceeded. Check the `retryAfter` property for when to retry.
 * 
 * Note: For secondary rate limits (abuse, concurrent), see AbuseRateLimitError.
 */
export class RateLimitError extends SdkError {
  constructor(message: string, public readonly retryAfter?: number, repo?: string) {
    super(message, 403, repo);
  }
}

/**
 * Error for secondary rate limit exceeded (HTTP 403).
 * 
 * GitHub returns this for abuse/secondary rate limits:
 * - 900 points/minute limit
 * - 100 concurrent requests limit
 * - 80 content-generating requests/minute
 * 
 * This requires exponential backoff, NOT the retry-after header.
 */
export class AbuseRateLimitError extends SdkError {
  constructor(message: string, repo?: string) {
    super(message, 403, repo);
  }
}

/**
 * Error for permission issues (HTTP 403).
 * 
 * Returned when the token lacks required permissions, indicated by
 * `resource_not_accessible_to_token` error code.
 * 
 * Do not retry - this requires token scope changes.
 */
export class PermissionError extends SdkError {
  constructor(message: string, repo?: string) {
    super(message, 403, repo);
  }
}

/**
 * General repository operation error.
 * 
 * Catches all other GitHub API errors for repository operations
 * that don't fit other specific error types.
 */
export class ReposError extends SdkError {
  constructor(message: string, statusCode: number | null = null, repo?: string) {
    super(message, statusCode, repo);
  }
}

/**
 * Error for search-specific failures.
 * 
 * Status codes:
 * - 401: No token provided
 * - 403: Rate limit exceeded (primary or secondary)
 * - 422: Invalid query syntax, unsupported search parameters
 * - 503: Search API temporarily unavailable
 */
export class SearchError extends SdkError {
  constructor(message: string, statusCode: number | null = null, repo?: string) {
    super(message, statusCode, repo);
  }
}

/**
 * Error for authentication check failures.
 */
export class AuthError extends SdkError {
  constructor(message: string, statusCode: number | null = null, repo?: string) {
    super(message, statusCode, repo);
  }
}

/**
 * Error for server errors (HTTP 5xx).
 */
export class ServerError extends SdkError {
  constructor(message: string, statusCode: number | null = null, repo?: string) {
    super(message, statusCode, repo);
  }
}
