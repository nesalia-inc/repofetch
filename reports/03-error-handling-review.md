# Error Handling Review: repofetch SDK

**Reviewer:** Senior Software Engineer — Functional Programming Specialist (Claude Code Subagent)
**Date:** 2026-04-13
**Scope:** SDK error handling — modules, fetch-transport, response-mapper, keychain

---

## Executive Summary

The repofetch SDK implements a functional error handling approach using the `@deessejs/fp` Result type, which is a positive design choice. However, there are several issues ranging from dead code to unhandled error cases and silent error swallowing that need attention for a project targeting "millions of users."

---

## 1. What Works Well

### 1.1 Functional Error Handling with Result Type
All public API functions return `Promise<Result<T, SdkError>>` instead of throwing exceptions. This is excellent for a library targeting AI assistants.

### 1.2 Well-Designed Error Type Hierarchy
```typescript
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
```

### 1.3 Zod Schema Validation for Error Arguments
Each error builder uses Zod schemas for runtime validation of error arguments.

### 1.4 Proper Distinction Between Rate Limit Types
Correctly distinguishes between primary rate limit (`RateLimitError`) and abuse rate limit (`AbuseRateLimitError`).

### 1.5 Good Documentation
Error builders have detailed JSDoc explaining when each error is returned.

---

## 2. Missing Error Cases and Bugs

### 2.1 CRITICAL: HTTP 429 (Too Many Requests) Not Explicitly Handled
**File:** `packages/sdk/src/internal/fetch-transport.ts`

HTTP 429 falls through to `ReposError` with `statusCode: 429`, conflating "Too Many Requests" with generic errors.

```typescript
switch (status) {
  case 404: return err(NotFoundError({ message }));
  case 401: return err(AuthenticationError({ message }));
  case 403: /* handles various 403 cases */
  case 422: return err(SearchError({ message, statusCode: status }));
  case 503: return err(SearchError({ message, statusCode: status }));
  default:
    if (status >= 500) {
      return err(ServerError({ message, statusCode: status }));
    }
    return err(ReposError({ message, statusCode: status })); // 429 falls here!
}
```

### 2.2 CRITICAL: No Retry Logic Despite Documentation
The documentation at `docs/architecture/sdk/dx/errors.md` explicitly states to implement exponential backoff for `AbuseRateLimitError`. The `@deessejs/fp` library has `retryAsync` with full exponential backoff support **but it is never used**.

```typescript
// @deessejs/fp retry.d.ts — available but unused
export interface RetryOptions {
  attempts?: number;
  delay?: number;
  backoff?: "exponential" | "linear" | "constant" | ((attempt: number, delay: number) => number);
  maxDelay?: number;
  predicate?: (error: Error) => boolean;
  jitter?: boolean;
  signal?: AbortSignal;
}
```

### 2.3 CRITICAL: Missing `retryAfter` in `AbuseRateLimitError`
```typescript
export const AbuseRateLimitError = error({
  name: 'AbuseRateLimitError',
  schema: z.object({
    message: z.string(),
    repo: z.string().optional(),
    // retryAfter is MISSING — should be present
  }),
});
```

GitHub's abuse rate limit responses include a `retry-after` header. The error should capture this.

### 2.4 Silent Base64 Decoding Failure
**File:** `packages/sdk/src/internal/response-mapper.ts` (lines 99-107)

```typescript
try {
  content = atob(base64Content);
} catch {
  content = '';  // Silent failure — data loss!
}
```

If GitHub returns malformed base64 content, this silently converts to an empty string instead of returning an error.

### 2.5 Silent Error Swallowing in `authGetStatus`
**File:** `packages/sdk/src/modules/auth.ts` (lines 42-50)

```typescript
if (isOk(userResult)) {
  user = userResult.value;
}
// If user request fails, we might have an invalid token
// but we can still get rate limit info - don't propagate error  <-- Silent swallow!
```

Invalid token is silently treated as unauthenticated.

### 2.6 Partial Failure Returns Only First Error in `reposRead`
**File:** `packages/sdk/src/modules/repos.ts` (lines 44-53)

```typescript
for (const result of results) {
  if (isErr(result)) {
    return result;  // Returns FIRST error only!
  }
}
```

If reading 5 files and 2 fail, the caller only knows about the first failure.

### 2.7 Invalid `Retry-After` Header Parsing
**File:** `packages/sdk/src/internal/fetch-transport.ts` (lines 41-48)

```typescript
function getRetryAfter(response: Response): number | undefined {
  const retryAfter = response.headers.get('Retry-After');
  if (retryAfter) {
    const seconds = parseInt(retryAfter, 10);
    return isNaN(seconds) ? undefined : seconds;
  }
  return undefined;
}
```

GitHub's `Retry-After` header can be either seconds (`"3600"`) or HTTP-date format (`"Wed, 01 Jan 2025 00:00:00 GMT"`). The SDK only handles the first case.

---

## 3. Improvements for Exhaustiveness

### 3.1 Dead Code: `flatMapResult` Imported But Never Used
**File:** `packages/sdk/src/modules/repos.ts` (line 9)

```typescript
import { ok, err, isOk, isErr, mapResult, flatMapResult } from '@deessejs/fp';
```

`flatMapResult` is imported but never used.

### 3.2 Dead Code: `rawRequest` Imported But Never Used
**File:** `packages/sdk/src/modules/auth.ts` (line 13)

```typescript
import { request, rawRequest } from '../internal/fetch-transport.js';
```

`rawRequest` is imported but never used.

### 3.3 No Test Coverage for `AbuseRateLimitError`
The `AbuseRateLimitError` type is defined and used but **no test** verifies this error is returned correctly.

### 3.4 Limited GitHub Error Code Detection
**File:** `packages/sdk/src/internal/fetch-transport.ts` (lines 119-125)

Only two GitHub error codes are checked:
- `resource_not_accessible_to_token` → PermissionError
- `abuse_rate_limit_exceeded` → AbuseRateLimitError

Many other codes are not handled:
- `code_search_disabled`
- `search_exhausted`
- `validation_failed`
- `requiresAuthentication`

### 3.5 Missing `rawRequest` Error Handling
**File:** `packages/sdk/src/internal/fetch-transport.ts` (lines 154-169)

This function returns a raw `Response` without any error handling. Network errors propagate as thrown exceptions.

---

## 4. Summary of Recommendations

### Critical (Should Fix Before Production)
1. Handle HTTP 429 explicitly (add case in switch statement)
2. Fix silent base64 decoding failure — return error instead of empty string
3. Add test coverage for `AbuseRateLimitError`
4. Fix `rawRequest` to return `Result` type instead of raw `Response`
5. **Implement retry logic** using `@deessejs/fp`'s `retryAsync`

### High Priority
6. Distinguish between "no token" vs "invalid token" in `authGetStatus`
7. Report all errors in `reposRead` partial failure
8. Parse `Retry-After` header as either seconds or HTTP-date format
9. Add more GitHub error code checks
10. Add `retryAfter` to `AbuseRateLimitError`

### Medium Priority
11. Remove dead code (`flatMapResult`, `rawRequest` imports)
12. Add input validation for `repo` parameter format
13. Consider adding `ValidationError` for malformed API responses

### Low Priority / Nice to Have
14. Add `getErrorCode` extraction for error codes beyond the two currently checked
15. Consider adding correlation IDs for debugging
