# Error Handling

All SDK operations return a `Result<T, E>` type. This is a discriminated union that makes every failure mode explicit.

```typescript
type Result<T, E extends Error> =
  | { ok: true; value: T }
  | { ok: false; error: E };
```

## Handling Errors

```typescript
const result = await client.repos.read('owner/repo', 'nonexistent/file.ts');

if (!result.ok) {
  console.log(result.error.statusCode);  // e.g., 404
  console.log(result.error.message);     // Human-readable message
  console.log(result.error.repo);        // The repo that caused the error
}
```

## Error Types

| Error Class | Status Code | Description |
|------------|-------------|-------------|
| `NotFoundError` | 404 | Repository, path, or file not found |
| `AuthenticationError` | 401 | Invalid or missing token |
| `RateLimitError` | 403 | Primary rate limit exceeded (check `retry-after` header) |
| `AbuseRateLimitError` | 403 | Secondary/abuse rate limit exceeded (requires **exponential backoff**) |
| `PermissionError` | 403 | Token lacks required permissions (`resource_not_accessible_to_token`) |
| `ReposError` | 4xx/5xx | General repository operation error |
| `SearchError` | 401/403/422/503 | Search-specific errors (see below) |
| `AuthError` | 4xx/5xx | Authentication check error |

### AbuseRateLimitError - Exponential Backoff Required

The `AbuseRateLimitError` is returned when GitHub's **secondary rate limits** are exceeded:

- 900 points/minute limit
- 100 concurrent requests limit
- 80 content-generating requests/minute limit

**This is different from `RateLimitError`.** Do NOT use the `retry-after` header directly. Instead, implement **exponential backoff**:

```typescript
import { AbuseRateLimitError } from '@nesalia/repofetch-sdk';

async function withExponentialBackoff<T>(
  fn: () => Promise<Result<T, Error>>,
  maxRetries = 5
): Promise<Result<T, Error>> {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const result = await fn();
    
    if (result.ok || !(result.error instanceof AbuseRateLimitError)) {
      return result;
    }
    
    // Exponential backoff: 1s, 2s, 4s, 8s, 16s...
    const delay = Math.pow(2, attempt) * 1000;
    await new Promise(resolve => setTimeout(resolve, delay));
  }
  
  return fn(); // Final attempt
}
```

### PermissionError - resource_not_accessible_to_token

This error (HTTP 403 with code `resource_not_accessible_to_token`) indicates the token lacks required permissions. **Do not retry with backoff** - this is a permission issue requiring token scope changes.

Check your token's scopes and ensure it has access to:
- `repo` scope for private repository access
- `read:org` for organization content

### SearchError Status Codes

| Status | Meaning |
|--------|---------|
| 401 | No token provided |
| 403 | Rate limit exceeded (primary or secondary) |
| 422 | Invalid query syntax, unsupported search parameters |
| 503 | Search API temporarily unavailable |

## Catching All Errors

All errors extend a base `SdkError` class:

```typescript
import { SdkError } from '@nesalia/repofetch-sdk';

try {
  const result = await client.repos.read('owner/repo', 'file.txt');
  // Handle result...
} catch (e) {
  if (e instanceof SdkError) {
    console.log(e.statusCode, e.message, e.repo);
  }
}
```

## Functional Error Handling Patterns

The functional approach makes error handling explicit through the Result type:

```typescript
import { reposLs, reposRead, createContext } from '@nesalia/repofetch-sdk';

const ctx = createContext({ token: process.env.GITHUB_TOKEN });

// Using the client
const lsResult = await client.repos.ls('owner/repo', 'src');
if (!lsResult.ok) {
  console.error(`Failed to list: ${lsResult.error.message}`);
  return;
}

// Using standalone functions directly
const readResult = await reposRead(ctx, 'owner/repo', 'file.ts');
if (!readResult.ok) {
  console.error(`Failed to read: ${readResult.error.message}`);
  return;
}
console.log(readResult.value.files[0].content);
```
