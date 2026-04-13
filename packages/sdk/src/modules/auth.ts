/**
 * Authentication operations module for the GitHub SDK.
 *
 * Provides functions for checking authentication status and rate limits.
 */

import type { GitHubContext, AuthStatus } from '../types.js';
import type { GitHubRateLimitResponse, GitHubUserResponse } from '../types.js';
import type { Result } from '@deessejs/fp';
import type { SdkError } from '../sdk-errors.js';
import { ok, err, isOk, isErr, mapResult } from '@deessejs/fp';
import { AuthError } from '../sdk-errors.js';
import { request, rawRequest } from '../internal/fetch-transport.js';
import { mapAuthStatus } from '../internal/response-mapper.js';

/**
 * Check authentication status and rate limit information.
 *
 * Makes two API calls:
 * 1. GET /user - to check authentication status
 * 2. GET /rate_limit - to get rate limit information
 *
 * @param ctx - The GitHub context
 * @returns Result containing auth status and rate limits or error
 *
 * @example
 * const result = await authGetStatus(ctx);
 * if (result.ok) {
 *   console.log(`User: ${result.value.user}`);
 *   console.log(`Core rate: ${result.value.rateLimits.core.remaining}/${result.value.rateLimits.core.limit}`);
 * }
 */
export async function authGetStatus(
  ctx: GitHubContext
): Promise<Result<AuthStatus, SdkError>> {
  // Determine if we should attempt authenticated request
  const hasToken = !!ctx.config.token;

  let user: GitHubUserResponse | null = null;

  // Try to get user info if we have a token
  if (hasToken) {
    const userResult = await request<GitHubUserResponse>(ctx, '/user');

    if (isOk(userResult)) {
      user = userResult.value;
    }
    // If user request fails, we might have an invalid token
    // but we can still get rate limit info - don't propagate error
  }

  // Get rate limit info
  const rateLimitResult = await request<GitHubRateLimitResponse>(ctx, '/rate_limit');

  // Use mapResult to transform the successful response
  return mapResult(rateLimitResult, (rateLimit) => {
    return mapAuthStatus(user, rateLimit, hasToken && !!user);
  });
}
