/**
 * Low-level HTTP transport for the GitHub SDK.
 */

import type { GitHubContext } from '../types.js';
import {
  SdkError,
  NotFoundError,
  AuthenticationError,
  RateLimitError,
  AbuseRateLimitError,
  PermissionError,
  ReposError,
  SearchError,
  AuthError,
  ServerError,
} from '../errors.js';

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
 */
export async function request<T>(
  ctx: GitHubContext,
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const url = `${ctx.config.baseUrl}${endpoint}`;
  const headers = buildHeaders(ctx);

  const response = await ctx.config.fetch(url, {
    ...options,
    headers: {
      ...headers,
      ...options.headers,
    },
  });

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
        throw new NotFoundError(message);

      case 401:
        throw new AuthenticationError(message);

      case 403:
        // Distinguish between different 403 cases
        if (errorCode === 'resource_not_accessible_to_token') {
          throw new PermissionError(message);
        }
        if (errorCode === 'abuse_rate_limit_exceeded') {
          throw new AbuseRateLimitError(message);
        }
        // Primary rate limit - check for retry-after header
        const retryAfter = getRetryAfter(response);
        throw new RateLimitError(message, retryAfter);

      case 422:
        throw new SearchError(message, status);

      case 503:
        throw new SearchError(message, status);

      default:
        if (status >= 500) {
          throw new ServerError(message, status);
        }
        // Generic error for other status codes
        throw new ReposError(message, status);
    }
  }

  // Parse and return JSON response
  return response.json() as Promise<T>;
}

/**
 * Makes a raw fetch request without JSON parsing.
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
