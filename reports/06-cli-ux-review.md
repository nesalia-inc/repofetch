# CLI UX & Performance Review: repofetch

**Reviewer:** Senior Engineer — Developer Experience Specialist (Claude Code Subagent)
**Date:** 2026-04-13
**Scope:** CLI (`packages/repofetch/src/cli.ts`) + SDK performance characteristics

---

## Executive Summary

The codebase demonstrates strong functional error handling patterns and security awareness, but the CLI layer needs significant UX improvements around argument parsing, validation, and output formats to serve AI assistants effectively.

---

## 1. UX Strengths

### 1.1 Excellent Functional Error Handling Architecture
The SDK uses `@deessejs/fp` Result types throughout, providing explicit error handling without exceptions.

### 1.2 Well-Documented Error Taxonomy
Comprehensive error types: `NotFoundError`, `AuthenticationError`, `RateLimitError`, `AbuseRateLimitError`, `PermissionError`, `ReposError`, `SearchError`, `ServerError`.

### 1.3 Alias System
The alias feature is a thoughtful UX addition for frequently accessed repositories.

### 1.4 Secure Token Storage
Using `keytar` for OS keychain integration is the correct approach.

### 1.5 Rich Auth Status Output
`repofetch auth status` displays comprehensive rate limit information with reset timestamps.

### 1.6 Multi-File Read Support
The `read` command supports multiple file paths in a single invocation.

---

## 2. Specific UX/Performance Concerns

### 2.1 CLI Argument Parsing: Manual String Manipulation
**Severity: HIGH**

**File:** `packages/repofetch/src/cli.ts`

```typescript
for (let i = 0; i < searchArgs.length; i++) {
  const arg = searchArgs[i];
  if (arg === "-r" || arg === "--repo") { repo = resolveAlias(searchArgs[++i]); }
  else if (arg === "-e" || arg === "--ext") { extensions.push(searchArgs[++i]); }
  else if (arg === "--limit") { limit = parseInt(searchArgs[++i], 10); }
}
```

**Problems:**
- No validation of argument values
- `parseInt` returns `NaN` without warning for `--limit abc`
- No support for `-rf file.txt` combined flags
- No tab completion support
- No automatic help generation

**Recommendation:** Use `mri`, `meow`, or `cac` for proper argument parsing.

### 2.2 Missing Input Validation
**Severity: HIGH**

```typescript
const repo = resolveAlias(args[1] || "");
// repo could be "invalid", "owner/", "/repo", etc.
```

No validation of repository format (`owner/repo`), paths, or query strings before API calls.

### 2.3 Error Messages Lack Actionability
**Severity: MEDIUM**

```typescript
if (isNotFoundError(error)) { console.error("Error: File not found"); }
else if (isRateLimitError(error)) { console.error("Error: Rate limited. Retry after " + (error.args.retryAfter ?? 'unknown') + "s"); }
```

**Problems:**
- "File not found" doesn't say *which* file
- Rate limit errors don't suggest *when* to retry
- No debug mode (`--debug`) for verbose error details
- No link to documentation

### 2.4 No Pagination Handling for Large Repos
**Severity: HIGH**

```typescript
const endpoint = `/repos/${repo}/git/trees/${branch}?recursive=1`;
```

**Problem:** GitHub's Trees API returns `truncated: true` when > 7000 entries. The SDK:
1. Doesn't warn users when results are truncated
2. No automatic pagination to get complete trees
3. Large monorepos (facebook/react, microsoft/vscode) will have incomplete trees

### 2.5 Search Returns Bogus Line Numbers
**Severity: MEDIUM**

```typescript
line: 1, // GitHub search doesn't provide line numbers in the code search API
```

Search results show `path:1` for all matches, which is misleading.

### 2.6 No Automatic Retry with Exponential Backoff
**Severity: MEDIUM**

Rate limit errors are detected but not retried. Users must implement their own retry loops.

### 2.7 No Conditional Requests (Caching)
**Severity: MEDIUM**

The transport layer doesn't implement:
- `ETag` header handling
- `Last-Modified` header handling
- 304 Not Modified responses

### 2.8 Search Default Limit Inconsistency
- SDK default: `per_page: 100`
- CLI default: `limit: 30`

### 2.9 Missing `--json` Output Flag
AI agents typically prefer machine-readable output. The CLI has no `--json` flag.

### 2.10 No Request Timeout
Long-running requests could hang indefinitely. GitHub API itself can be slow.

### 2.11 Tree Output Uses Wrong Unicode Character
**Severity: LOW**

```typescript
const connector = isEntryLast ? String.fromCharCode(96) + "--- " : "|--- ";
// CharCode(96) is a backtick (`), not a proper box-drawing character
```

---

## 3. Performance Optimization Recommendations

### 3.1 Implement Pagination for Tree API

```typescript
async function getFullTree(ctx: GitHubContext, repo: string, branch: string): Promise<Result<TreeResult>> {
  let allEntries: GitHubTreeEntry[] = [];
  let page = 1;
  let hasNextPage = true;

  while (hasNextPage) {
    const endpoint = `/repos/${repo}/git/trees/${branch}?recursive=1&page=${page}`;
    const result = await request<GitHubTreeResponse>(ctx, endpoint);
    // ... accumulate entries, check Link header for next page
  }
}
```

### 3.2 Add Automatic Retry with Exponential Backoff

```typescript
async function requestWithRetry<T>(ctx: GitHubContext, endpoint: string, retries = 3): Promise<Result<T, SdkError>> {
  for (let i = 0; i < retries; i++) {
    const result = await request<T>(ctx, endpoint);
    if (result.ok) return result;

    if (isAbuseRateLimitError(result.error)) {
      const delay = Math.min(1000 * Math.pow(2, i) + Math.random() * 1000, 32000);
      await sleep(delay);
      continue;
    }
    return result;
  }
  return result;
}
```

### 3.3 Add Response Caching

Implement in-memory cache with ETag support.

### 3.4 Consider Streaming for Large File Reads

For files >1MB, use streaming to avoid memory pressure.

### 3.5 Replace Manual CLI Parsing with a Library

```typescript
import meow from 'meow';
// or
import { cac } from 'cac';

const cli = meow(`
  Usage
    $ repofetch <command> [options]
`, {
  importMeta: import.meta,
  flags: {
    depth: { type: 'number', short: 'd', default: 3 },
    ext: { type: 'string', short: 'e' },
    repo: { type: 'string', short: 'r' },
  }
});
```

---

## 4. Summary Table

| Area | Rating | Key Issue |
|------|--------|-----------|
| Error Handling | Excellent | Functional Result types throughout |
| CLI Parsing | Poor | Manual string manipulation |
| Input Validation | None | No Zod/schema validation |
| Pagination | Missing | Tree API truncates at 7K items |
| Caching | None | No ETag/conditional requests |
| Retry Logic | Missing | No exponential backoff |
| Bundle Size | Large | 410K+ for @deessejs/fp alone |
| Native Dependencies | Problematic | keytar requires libsecret on Linux |
| Output Formats | Poor | No JSON output option for AI consumption |

---

## Priority Actions

| Priority | Action |
|----------|--------|
| P0 | Replace manual CLI parsing with yargs/commander/meow |
| P0 | Add `--json` output flag for AI consumption |
| P1 | Implement pagination for Tree API |
| P1 | Add retry with exponential backoff |
| P1 | Fix error messages to include context (file path, repo) |
| P2 | Add `--depth` truncation warning for large repos |
| P2 | Add debug mode (`--debug`) |
| P3 | Implement response caching with ETag |
| P3 | Fix Unicode character in tree output |
