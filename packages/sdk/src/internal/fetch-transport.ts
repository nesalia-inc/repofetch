/**
 * Low-level HTTP transport for the GitHub SDK.
 *
 * All errors are returned via Result type, not thrown.
 */

import type { GitHubContext } from '../types.js';
import type { Result } from '@deessejs/fp';
import {
  NotFoundError,
  AuthenticationError,
  RateLimitError,
  AbuseRateLimitError,
  PermissionError,
  ReposError,
  SearchError,
  ServerError,
  type SdkError,
} from '../sdk-errors.js';
import { ok, err } from '@deessejs/fp';

/**
 * Headers to include with GitHub API requests.
 */
function buildHeaders(ctx: GitHubContext): Record<string, string> {
  const headers: Record<string, string> = {
    'Accept': 'application/vnd.github.v3+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };

  if (ctx.config.token) {
    headers['Authorization'] = `Bearer ${ctx.config.token}`;
  }

  return headers;
}

/**
 * Extracts the retry-after value from a Response headers.
 */
function getRetryAfter(response: Response): number | undefined {
  const retryAfter = response.headers.get('Retry-After');
  if (retryAfter) {
    const seconds = parseInt(retryAfter, 10);
    return isNaN(seconds) ? undefined : seconds;
  }
  return undefined;
}

/**
 * Checks for GitHub error codes in the response body.
 */
async function getErrorCode(response: Response): Promise<string | null> {
  try {
    const body = await response.json();
    return body.code ?? null;
  } catch {
    return null;
  }
}

/**
 * Makes an HTTP request to the GitHub API.
 *
 * Returns a Result type instead of throwing exceptions.
 */
export async function request<T>(
  ctx: GitHubContext,
  endpoint: string,
  options: RequestInit = {}
): Promise<Result<T, SdkError>> {
  const url = `${ctx.config.baseUrl}${endpoint}`;
  const headers = buildHeaders(ctx);

  let response: Response;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000); // 30s timeout

  try {
    response = await ctx.config.fetch(url, {
      ...options,
      headers: {
        ...headers,
        ...options.headers,
      },
      signal: controller.signal,
    });
  } catch (networkError) {
    clearTimeout(timeoutId);
    const error = ReposError({
      message: networkError instanceof Error ? networkError.message : 'Network error occurred',
      statusCode: null,
    });
    return err(error);
  } finally {
    clearTimeout(timeoutId);
  }

  // Handle error responses
  if (!response.ok) {
    const status = response.status;
    let message = response.statusText;

    // Try to get more details from response body
    try {
      const body = await response.json();
      if (body.message) {
        message = body.message;
      }
    } catch {
      // Use status text if body parsing fails
    }

    // Extract error code if present
    const errorCode = await getErrorCode(response);

    // Handle specific error types
    switch (status) {
      case 404:
        return err(NotFoundError({ message }));

      case 401:
        return err(AuthenticationError({ message }));

      case 403:
        // Distinguish between different 403 cases
        const rateLimitFlag = response.headers.get('x-ratelimit-flag');
        if (errorCode === 'resource_not_accessible_to_token') {
          return err(PermissionError({ message }));
        }
        if (errorCode === 'abuse_rate_limit_exceeded' ||
            errorCode === 'secondary_rate_limit_exceeded' ||
            rateLimitFlag === 'Abuse rate limit') {
          return err(AbuseRateLimitError({ message }));
        }
        // Primary rate limit - check for retry-after header
        const retryAfter = getRetryAfter(response);
        return err(RateLimitError({ message, retryAfter }));

      case 422:
        return err(SearchError({ message, statusCode: status }));

      case 503:
        return err(SearchError({ message, statusCode: status }));

      case 429:
        const retryAfter429 = getRetryAfter(response);
        return err(RateLimitError({ message: message || 'Rate limit exceeded', retryAfter: retryAfter429 }));

      default:
        if (status >= 500) {
          return err(ServerError({ message, statusCode: status }));
        }
        // Generic error for other status codes
        return err(ReposError({ message, statusCode: status }));
    }
  }

  // Parse and return JSON response
  const data = await response.json();
  return ok(data as T);
}

/**
 * Makes a raw fetch request without JSON parsing.
 * Returns the raw Response object for error handling by caller.
 */
export async function rawRequest(
  ctx: GitHubContext,
  endpoint: string,
  options: RequestInit = {}
): Promise<Response> {
  const url = `${ctx.config.baseUrl}${endpoint}`;
  const headers = buildHeaders(ctx);

  return ctx.config.fetch(url, {
    ...options,
    headers: {
      ...headers,
      ...options.headers,
    },
  });
}

/**
 * Sleep for the specified number of milliseconds.
 */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Makes an HTTP request with automatic retry on retryable errors.
 *
 * Retries 3 times with exponential backoff (1s, 2s, 4s) plus jitter.
 * Only retries on ServerError (5xx) or AbuseRateLimitError.
 *
 * @param ctx - The GitHub context
 * @param endpoint - API endpoint
 * @param options - Request options
 * @param maxRetries - Maximum number of retries (default: 3)
 */
export async function requestWithRetry<T>(
  ctx: GitHubContext,
  endpoint: string,
  options: RequestInit = {},
  maxRetries = 3
): Promise<Result<T, SdkError>> {
  let lastError: SdkError;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    const result = await request<T>(ctx, endpoint, options);

    if (result.ok) return result;

    const error = result.error;

    // Only retry on retryable errors
    if (error.name !== 'ServerError' && error.name !== 'AbuseRateLimitError') {
      return result;
    }

    // Don't retry on last attempt
    if (attempt === maxRetries - 1) return result;

    // Calculate backoff with jitter
    const baseDelay = Math.min(1000 * Math.pow(2, attempt), 30000);
    const jitter = Math.random() * 500;
    await sleep(baseDelay + jitter);

    lastError = error;
  }

  return err(lastError!);
}
