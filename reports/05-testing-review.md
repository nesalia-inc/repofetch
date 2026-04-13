# Testing Quality Review: repofetch

**Reviewer:** Senior QA Engineer (Claude Code Subagent)
**Date:** 2026-04-13
**Scope:** SDK tests (`packages/sdk/tests/`) + CLI package

---

## Executive Summary

The SDK package (`packages/sdk`) has moderate test coverage for its core functionality, but the `packages/repofetch` CLI package has **zero tests** despite having non-trivial logic. Several critical error paths and edge cases remain untested.

---

## 1. Testing Strengths

### a) Good Functional Error Handling Tests
Tests properly verify that each module returns the correct error types for HTTP status codes.

### b) Appropriate Use of vi.mock for Keytar
```typescript
vi.mock('../src/internal/keychain.js', () => ({
  getToken: vi.fn().mockResolvedValue(null),
}));
```

### c) Inline Mock Pattern for HTTP
Using inline `mockFetch` functions provides clear, readable test setup.

### d) Proper Result Type Assertions
Tests correctly check `result.ok` before accessing `result.value` or `result.error`.

### e) Multi-file Read Testing
`repos-read.test.ts` tests concurrent file fetching with a `callIndex` counter.

---

## 2. Coverage Gaps and Missing Test Cases

### CRITICAL: packages/repofetch Has No Tests

The directory `packages/repofetch/tests/` is **empty**. This is a CLI package with complex logic:
- Complex argument parsing
- Alias resolution logic
- File system operations
- Error message formatting

**This violates the project's own engineering standards**: "Tests are required."

### CRITICAL: Untested Error Paths in SDK

| Error Type | Trigger | HTTP Status | Tested? |
|------------|---------|-------------|---------|
| `AbuseRateLimitError` | `code: "abuse_rate_limit_exceeded"` | 403 | **NO** |
| `PermissionError` | `code: "resource_not_accessible_to_token"` | 403 | **NO** |
| `SearchError` | 422 (Unprocessable Entity) | 422 | **NO** |
| `SearchError` | 503 (Service Unavailable) | 503 | **NO** |
| `AuthError` | Auth module failures | varies | **NO** |

### HIGH: Missing Network Error Test

**File:** `packages/sdk/src/internal/fetch-transport.ts` (lines 84-90)

```typescript
try {
  response = await ctx.config.fetch(url, {...});
} catch (networkError) {
  const error = ReposError({ message: networkError instanceof Error ? networkError.message : 'Network error occurred', statusCode: null });
  return err(error);
}
```

**No test verifies this catch block** — what happens when fetch throws?

### HIGH: Untested Validation Logic

| Function | Missing Test Cases |
|----------|-------------------|
| `reposRead` | Empty `paths` array returns `ReposError` |
| `searchSearch` | Query building with extensions |
| `treeGetTree` | Depth limiting algorithm correctness |
| `buildTreeFromFlatList` | Truncated tree handling |

### MEDIUM: Untested Keychain Module
`setToken`, `deleteToken` are exported and used by CLI but not tested.

### MEDIUM: Untested `rawRequest` Function
`rawRequest` in `fetch-transport.ts` is exported but has no tests.

### MEDIUM: Edge Cases Not Tested

| Scenario | Status |
|----------|--------|
| Malformed repo string | Not tested |
| Path with leading `/` | Not tested |
| Empty search results | Tested |
| Truncated GitHub API response | Not tested |
| `Retry-After` header parsing | Not tested |
| `code` field extraction from error body | Not tested |

### LOW: Tree Depth Limiting Bug
The `limitDepth` function appears to always return `'file'` regardless of value:
```typescript
result[key] = value === 'file' ? 'file' : 'file';  // Always 'file'!
```

Tests only check `toHaveProperty('src')` but don't verify the actual depth behavior.

---

## 3. Testing Pattern Recommendations

### Issue 1: Manual Type Guards
Each test file defines its own `isXxxError` functions:

```typescript
function isNotFoundError(error: SdkError): boolean {
  return error.name === 'NotFoundError';
}
```

**Recommendation**: Export type guards from `sdk-errors.ts`.

### Issue 2: No Shared Fixtures/Mock Factories
Every test file redefines `mockFetch`. Consider a shared fixture file.

### Issue 3: No Test for Concurrent Request Failure in reposRead
`reposRead` makes concurrent requests but only returns the first error. No test covers partial failure scenarios.

### Issue 4: Missing beforeEach/afterEach Cleanup
Tests don't reset mocks between tests.

### Issue 5: No Type Tests
No `*.test-d.ts` files for type-level testing.

---

## 4. Summary of Recommended Actions

| Priority | Action | Files Affected |
|----------|--------|----------------|
| CRITICAL | Add tests for CLI (repofetch package) | `packages/repofetch/tests/*.test.ts` |
| CRITICAL | Add tests for `AbuseRateLimitError` | `search.test.ts`, `repos.test.ts` |
| CRITICAL | Add tests for `PermissionError` | `repos.test.ts`, `tree.test.ts` |
| HIGH | Add network error test | `fetch-transport.test.ts` (new) |
| HIGH | Add 422/503 SearchError tests | `search.test.ts` |
| HIGH | Verify tree depth limiting behavior | `tree.test.ts` |
| MEDIUM | Export type guards from sdk-errors.ts | `src/sdk-errors.ts` |
| MEDIUM | Create shared mock fixtures | `tests/fixtures/` |
| MEDIUM | Add test for `reposRead` empty paths | `repos-read.test.ts` |
| MEDIUM | Add beforeEach/afterEach cleanup | All test files |
| LOW | Add TypeScript type tests | `tests/**/*.test-d.ts` |
| LOW | Test keychain module | `keychain.test.ts` (new) |

---

## File Reference Summary

**SDK Test Files (Reviewed):**
- `packages/sdk/tests/context.test.ts`
- `packages/sdk/tests/repos.test.ts`
- `packages/sdk/tests/repos-read.test.ts`
- `packages/sdk/tests/auth.test.ts`
- `packages/sdk/tests/tree.test.ts`
- `packages/sdk/tests/search.test.ts`

**SDK Source Files (Reviewed):**
- `packages/sdk/src/context.ts`
- `packages/sdk/src/modules/repos.ts`
- `packages/sdk/src/modules/search.ts`
- `packages/sdk/src/modules/tree.ts`
- `packages/sdk/src/modules/auth.ts`
- `packages/sdk/src/internal/fetch-transport.ts`
- `packages/sdk/src/internal/response-mapper.ts`
- `packages/sdk/src/internal/keychain.ts`
- `packages/sdk/src/sdk-errors.ts`

**CLI Source Files (No Tests):**
- `packages/repofetch/src/cli.ts`
- `packages/repofetch/src/index.ts`
