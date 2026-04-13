# Architectural Review: repofetch

**Reviewer:** Senior Software Architect (Claude Code Subagent)
**Date:** 2026-04-13
**Scope:** Full codebase review — SDK + CLI

---

## Executive Summary

**repofetch** is a TypeScript monorepo providing a SDK and CLI for AI agents to query GitHub repositories without cloning. It uses pnpm workspaces with Turbo, `@deessejs/fp` for functional error handling, and Zod for schema validation. The architecture is sound for its current scope but has several concerns that will become problematic at millions-of-users scale.

---

## 1. What Works Well Architecturally

### 1.1 Clean Separation of Concerns
The monorepo structure with two distinct packages is well-designed:
- **`@nesalia/repofetch-sdk`**: Core library with HTTP transport, response mapping, and domain modules
- **`@nesalia/repofetch`**: Thin CLI wrapper that re-exports SDK functionality

```
packages/
├── sdk/src/
│   ├── modules/          # Domain operations (repos, search, tree, auth)
│   ├── internal/          # Infrastructure (fetch-transport, keychain, response-mapper)
│   ├── context.ts         # Dependency injection
│   ├── types.ts           # Type definitions
│   └── sdk-errors.ts      # Typed error definitions
└── repofetch/src/
    └── cli.ts             # CLI commands (thin layer)
```

### 1.2 Functional Error Handling with Result Type
The use of `@deessejs/fp` Result type is excellent for a project targeting "exhaustive error handling":

```typescript
// From fetch-transport.ts
export async function request<T>(
  ctx: GitHubContext,
  endpoint: string,
  options: RequestInit = {}
): Promise<Result<T, SdkError>>
```

All operations return `Result<T, SdkError>` rather than throwing, making error handling explicit at every call site.

### 1.3 Dependency Injection via Context
The `GitHubContext` pattern is a solid approach for testability and configurability:

```typescript
export interface GitHubContext {
  config: ResolvedConfig;
}
```

### 1.4 Response Mapping Layer
The `response-mapper.ts` properly separates API response transformation from business logic.

### 1.5 Testability
Tests use Vitest with proper mocking via injectable `fetch` in context config.

### 1.6 Type-Safe Error Schemas with Zod
Error definitions use Zod schemas for runtime validation.

---

## 2. Specific Concerns and Anti-Patterns

### 2.1 Critical: Bug in Tree Depth Limiting
**File:** `packages/sdk/src/modules/tree.ts` (lines 54-59)

```typescript
if (depth >= maxDepth) {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(tree)) {
    result[key] = value === 'file' ? 'file' : 'file';  // BUG: Always 'file'
  }
  return result;
}
```

Both branches of the ternary return `'file'`. The code should preserve the `'file'` vs `'tree'` distinction.

### 2.2 Critical: No Pagination Support
GitHub's API returns paginated results (default 30 items, max 100). The SDK has no pagination support — `reposLs` makes a single request and returns all items without pagination controls. Large repositories will return incomplete results.

### 2.3 Critical: No Retry Logic for Transient Failures
The `request` function returns errors immediately without retry attempts. GitHub API returns 503 errors that are often transient. For millions of users, network blips cause immediate failures.

### 2.4 High: Silent Failures in Base64 Decoding
**File:** `packages/sdk/src/internal/response-mapper.ts` (lines 99-108)

```typescript
try {
  content = atob(base64Content);
} catch {
  content = '';  // Silent failure
}
```

If base64 decoding fails, the error is silently swallowed.

### 2.5 High: No Caching Layer
No caching mechanism for repeated `ls` calls. GitHub rate limits (5000/hour authenticated) will be hit quickly.

### 2.6 High: No Observability/Logging
No logging, request tracing, or metrics collection for debugging production issues.

### 2.7 Medium: Unsafe Global Process Declaration
**File:** `packages/sdk/src/context.ts` (lines 30-31)

```typescript
declare const process: { env: { [key: string]: any } } | undefined;
```

This bypasses TypeScript's null checking.

### 2.8 Medium: No Request Timeout Configuration
Long-running requests could hang indefinitely. GitHub API itself can be slow.

### 2.9 Medium: `SdkError` Union Type Fragility
The union is created from function return types. If `NotFoundError` is refactored, `SdkError` doesn't automatically update.

### 2.10 Medium: `rawRequest` Bypasses Error Handling
The `rawRequest` function is exported but returns a raw `Response`, forcing the caller to handle errors inconsistently.

---

## 3. SOLID Principles Analysis

| Principle | Status | Notes |
|-----------|--------|-------|
| **S**ingle Responsibility | Partial | `repos.ts` has 3 operations - reasonable but could split further |
| **O**pen/Closed | Weak | No extension points - adding new GitHub APIs requires modifying existing modules |
| **L**iskov Substitution | N/A | No inheritance hierarchy |
| **I**nterface Segregation | Good | Focused module interfaces |
| **D**ependency Inversion | Good | `GitHubContext` abstracts HTTP, config, and storage |

**Open/Closed concern**: The SDK is not designed for extension without modification.

---

## 4. Monorepo Structure Assessment

**Good:**
- Two packages with clear separation
- Turbo's `dependsOn: ["^build"]` ensures correct build order
- Shared tooling is consistent

**Could Improve:**
- No shared/internal package for common types
- ESLint config is minimal

---

## 5. Recommendations for Millions-of-Users Scale

### 5.1 Reliability Improvements
1. **Retry with exponential backoff**: Implement circuit breaker pattern
2. **Timeout configuration**: Add configurable request timeouts (default 30s)
3. **Health checks**: Add a `ping()` or `health()` method

### 5.2 Performance Improvements
1. **Caching layer**: Optional in-memory cache with TTL
2. **Pagination**: Full cursor-based pagination support
3. **Request coalescing**: Deduplicate concurrent requests

### 5.3 Observability
1. **Logging interface**: Injectable logger via context
2. **Request tracing**: Correlation IDs
3. **Metrics**: Request counts, latencies, error rates

### 5.4 API Design Improvements
1. **Consistent naming**: Consider `repos.list()`, `repos.read()` instead of `reposLs`
2. **Pagination parameters**: Standard `page`, `per_page` or `cursor`
3. **Streaming**: For large file reads

---

## 6. Summary

| Category | Rating | Notes |
|----------|--------|-------|
| Architecture | 7/10 | Solid foundation, clean module separation |
| Error Handling | 8/10 | Excellent Result pattern, typed errors |
| Testability | 8/10 | Good mocking, high coverage |
| Production Readiness | 5/10 | Missing pagination, retries, caching, observability |
| Scalability | 4/10 | No caching, no retry logic, no pagination |

**Verdict**: The codebase demonstrates senior-level design thinking in its functional error handling approach and dependency injection. However, for "millions of users" as stated in the project goals, critical infrastructure is missing: no pagination, no retry logic, no caching, and limited observability.

**Priority Fixes**:
1. Fix tree depth limiting bug
2. Add pagination support
3. Implement retry with exponential backoff
4. Add caching layer
5. Add observability/logging interface
