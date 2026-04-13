# Security Review: repofetch

**Reviewer:** Senior Security Engineer (Claude Code Subagent)
**Date:** 2026-04-13
**Scope:** Full codebase review — SDK + CLI

---

## Executive Summary

This is a well-structured TypeScript monorepo with functional error handling via `@deessejs/fp` Result types. The codebase demonstrates good security fundamentals, but has significant vulnerabilities that must be addressed before production use at scale.

---

## 1. Security Strengths

### 1.1 Functional Error Handling with Result Type
The SDK uses `@deessejs/fp` Result type throughout, making error handling explicit and **preventing silent failures**. Errors cannot be accidentally ignored by callers.

### 1.2 Zod Schema Validation for Errors
Error builders use Zod schemas to validate error data structure at runtime.

### 1.3 Keytar Integration for Secure Token Storage
Tokens are stored in the OS keychain via `keytar`, avoiding plaintext storage. This is the correct approach.

### 1.4 Explicit Authentication Requirement for Search
The search module explicitly requires authentication and returns an error without making an API call if no token is present.

### 1.5 Comprehensive Error Type System
Granular error types enable precise error handling by consumers.

### 1.6 Config Resolution Pattern
Token priority resolution (explicit config > env var > keychain) is a well-established secure pattern.

---

## 2. Vulnerabilities and Risks

### CRITICAL Severity

#### V-1: Authorization Header Uses Wrong Scheme for PATs
**Location:** `packages/sdk/src/internal/fetch-transport.ts` (line 32)

```typescript
headers['Authorization'] = `Bearer ${ctx.config.token}`;
```

**Issue**: GitHub's API uses different authentication schemes:
- **Bearer tokens** (OAuth): `Authorization: Bearer <token>`
- **Personal Access Tokens (PATs)**: `Authorization: token <token>`

Using `Bearer` with a PAT will cause silent authentication failures.

**Remediation**:
```typescript
const isOAuthToken = token.startsWith('ghp_') || token.startsWith('github_pat_');
headers['Authorization'] = isOAuthToken
  ? `Bearer ${token}`
  : `token ${token}`;
```

#### V-2: No Input Validation on `repo` Parameter — Path Injection Risk
**Location:** `packages/sdk/src/modules/repos.ts` (lines 18-29)

```typescript
const endpoint = "/repos/" + repo + "/contents/" + clean;
```

**Issue**: The `repo` parameter is used directly in URL construction with no validation.

**Remediation**:
```typescript
const REPO_REGEX = /^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/;
function validateRepo(repo: string): boolean {
  return REPO_REGEX.test(repo) && repo.length <= 100;
}
```

#### V-3: Path Traversal Vulnerability in `path` Parameter
**Location:** `packages/sdk/src/modules/repos.ts` (lines 14-16, 23)

```typescript
function cleanPath(path: string): string {
  return path.startsWith("/") ? path.slice(1) : path;
}
```

**Issue**: `cleanPath` only strips leading slashes. It does NOT prevent:
- `..` sequences: `../../../etc/passwd`
- URL-encoded traversal: `%2e%2e%2f`

**Remediation**:
```typescript
function cleanPath(path: string): string {
  let cleaned = path.startsWith("/") ? path.slice(1) : path;
  const normalized = path.normalize(cleaned);
  if (normalized.startsWith('..') || normalized.includes('/..')) {
    throw new Error('Invalid path: traversal not allowed');
  }
  return normalized;
}
```

---

### HIGH Severity

#### V-4: URL Construction Without Proper Encoding in Search
**Location:** `packages/sdk/src/modules/search.ts` (lines 67-72)

```typescript
const params = new URLSearchParams({
  q: searchQuery,
  per_page: String(opts?.limit ?? 100),
});
const endpoint = `/search/code?${params.toString()}`;
```

While `URLSearchParams` does encode values, the query is built by simple concatenation.

#### V-5: Branch Parameter Not Validated
**Location:** `packages/sdk/src/modules/tree.ts` (line 39)

```typescript
const endpoint = `/repos/${repo}/git/trees/${branch}?recursive=1`;
```

**Issue**: `branch` parameter is used directly in URL path without validation.

#### V-6: No HTTPS Enforcement for Custom Base URLs
**Location:** `packages/sdk/src/context.ts` (lines 23, 65)

```typescript
const DEFAULT_BASE_URL = 'https://api.github.com';
```

Users can configure a custom `baseUrl` that uses HTTP instead of HTTPS, exposing the token.

---

### MEDIUM Severity

#### V-7: Error Message Information Leakage
**Location:** `packages/sdk/src/internal/fetch-transport.ts` (lines 97-105)

Raw GitHub API error messages are passed through to consumers, potentially exposing internal details.

#### V-8: Generic Keytar Service Name
**Location:** `packages/sdk/src/internal/keychain.ts` (line 4)

```typescript
const SERVICE_NAME = 'repofetch';
```

Other applications might use the same name, potentially causing token overwriting.

**Remediation**: Use `nesalia-repofetch-github-token`.

#### V-9: Alias File World-Readable on Unix
**Location:** `packages/repofetch/src/cli.ts` (lines 16-19, 23-30)

The config directory and alias file are created with default permissions. Other users could read repository aliases.

#### V-10: Silent Base64 Decoding Failures
**Location:** `packages/sdk/src/internal/response-mapper.ts` (lines 100-108)

Base64 decoding failures silently return empty content, masking encoding issues.

---

### LOW Severity

#### V-11: No Request Timeout
No timeout is configured for fetch requests. Long-running requests could hang indefinitely.

#### V-12: Rate Limit Retry Information Exposure
The `retryAfter` value from GitHub headers is exposed, revealing rate limit implementation details.

---

## 3. Summary of Remediation Priorities

| ID | Severity | Issue | Priority |
|----|----------|-------|----------|
| V-1 | Critical | Wrong Authorization scheme for PATs | P0 |
| V-2 | Critical | No repo parameter validation | P0 |
| V-3 | Critical | Path traversal possible | P0 |
| V-4 | High | URL encoding in search | P1 |
| V-5 | High | Branch not validated | P1 |
| V-6 | High | No HTTPS enforcement | P1 |
| V-7 | Medium | Error message leakage | P2 |
| V-8 | Medium | Generic keytar service name | P2 |
| V-9 | Medium | Alias file permissions | P2 |
| V-10 | Medium | Silent base64 failures | P3 |
| V-11 | Low | No request timeout | P3 |
| V-12 | Low | Retry info exposure | P3 |

---

## 4. Recommendations

1. **Before Release (P0)**: Fix V-1, V-2, V-3 — these will cause immediate user-facing failures or security issues.

2. **Before Scale (P1)**: Address V-4, V-5, V-6 — these will cause issues at scale.

3. **Future Improvements (P2-P3)**: Address remaining issues as technical debt.

4. **Security Testing**: Add security-focused unit tests for input validation functions, path sanitization, and authorization header construction.

5. **Documentation**: Document the expected token format (PAT vs OAuth) clearly for users.
