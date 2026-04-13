/**
 * Error handling module for the GitHub SDK.
 *
 * All SDK operations return a Result type that makes error handling explicit.
 * Uses @deessejs/fp for the Result type and error builders for SDK-specific errors.
 */

// Re-export Result type from @deessejs/fp
export type { Result, Ok, Err } from '@deessejs/fp';

// Re-export error builders for SDK-specific errors
export {
  NotFoundError,
  AuthenticationError,
  RateLimitError,
  AbuseRateLimitError,
  PermissionError,
  ReposError,
  SearchError,
  AuthError,
  ServerError,
} from './sdk-errors.js';

// Re-export SdkError type for compatibility (instanceof checks)
export type { SdkError } from './sdk-errors.js';
