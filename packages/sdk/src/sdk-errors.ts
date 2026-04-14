/**
 * SDK-specific error builders using @deessejs/fp Error system.
 *
 * These errors are used with the @deessejs/fp Result type for explicit
 * error handling without throwing exceptions.
 */

import { error } from '@deessejs/fp';
import { z } from 'zod';

/**
 * NotFoundError - Resource not found (HTTP 404).
 */
export const NotFoundError = error({
  name: 'NotFoundError',
  schema: z.object({
    message: z.string(),
    repo: z.string().optional(),
  }),
});

/**
 * AuthenticationError - Authentication failure (HTTP 401).
 */
export const AuthenticationError = error({
  name: 'AuthenticationError',
  schema: z.object({
    message: z.string(),
    repo: z.string().optional(),
  }),
});

/**
 * RateLimitError - Primary rate limit exceeded (HTTP 403).
 *
 * GitHub returns this when the primary rate limit (5,000/hour for authenticated)
 * is exceeded. Check the `retryAfter` property for when to retry.
 */
export const RateLimitError = error({
  name: 'RateLimitError',
  schema: z.object({
    message: z.string(),
    retryAfter: z.number().optional(),
    repo: z.string().optional(),
  }),
});

/**
 * AbuseRateLimitError - Secondary rate limit exceeded (HTTP 403).
 *
 * GitHub returns this for abuse/secondary rate limits:
 * - 900 points/minute limit
 * - 100 concurrent requests limit
 * - 80 content-generating requests/minute
 *
 * This requires exponential backoff, NOT the retry-after header.
 */
export const AbuseRateLimitError = error({
  name: 'AbuseRateLimitError',
  schema: z.object({
    message: z.string(),
    repo: z.string().optional(),
  }),
});

/**
 * PermissionError - Permission issues (HTTP 403).
 *
 * Returned when the token lacks required permissions, indicated by
 * `resource_not_accessible_to_token` error code.
 */
export const PermissionError = error({
  name: 'PermissionError',
  schema: z.object({
    message: z.string(),
    repo: z.string().optional(),
  }),
});

/**
 * ReposError - General repository operation error.
 *
 * Catches all other GitHub API errors for repository operations
 * that don't fit other specific error types.
 */
export const ReposError = error({
  name: 'ReposError',
  schema: z.object({
    message: z.string(),
    statusCode: z.number().nullable().optional(),
    repo: z.string().optional(),
  }),
});

/**
 * SearchError - Search-specific failures.
 *
 * Status codes:
 * - 401: No token provided
 * - 403: Rate limit exceeded (primary or secondary)
 * - 422: Invalid query syntax, unsupported search parameters
 * - 503: Search API temporarily unavailable
 */
export const SearchError = error({
  name: 'SearchError',
  schema: z.object({
    message: z.string(),
    statusCode: z.number().nullable().optional(),
    repo: z.string().optional(),
  }),
});

/**
 * AuthError - Authentication check failures.
 */
export const AuthError = error({
  name: 'AuthError',
  schema: z.object({
    message: z.string(),
    statusCode: z.number().nullable().optional(),
    repo: z.string().optional(),
  }),
});

/**
 * ServerError - Server errors (HTTP 5xx).
 */
export const ServerError = error({
  name: 'ServerError',
  schema: z.object({
    message: z.string(),
    statusCode: z.number().nullable().optional(),
    repo: z.string().optional(),
  }),
});

/**
 * Base SdkError type - represents any SDK error.
 * Used for Result error types that can be any SDK error.
 */
export type SdkError =
  | ReturnType<typeof NotFoundError>
  | ReturnType<typeof AuthenticationError>
  | ReturnType<typeof RateLimitError>
  | ReturnType<typeof AbuseRateLimitError>
  | ReturnType<typeof PermissionError>
  | ReturnType<typeof ReposError>
  | ReturnType<typeof SearchError>
  | ReturnType<typeof AuthError>
  | ReturnType<typeof ServerError>;

/**
 * Type guard for NotFoundError.
 */
export function isNotFoundError(error: SdkError): error is ReturnType<typeof NotFoundError> {
  return error.name === 'NotFoundError';
}

/**
 * Type guard for RateLimitError.
 */
export function isRateLimitError(error: SdkError): error is ReturnType<typeof RateLimitError> {
  return error.name === 'RateLimitError';
}

/**
 * Type guard for AuthenticationError.
 */
export function isAuthenticationError(error: SdkError): error is ReturnType<typeof AuthenticationError> {
  return error.name === 'AuthenticationError';
}