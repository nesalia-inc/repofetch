# Feature: Error Handling

Comprehensive, typed error handling using the Result pattern.

## The Result Pattern

All SDK operations return a `Result<T, E>` type instead of throwing exceptions:

```typescript
import { createClient } from '@nesalia/repofetch-sdk';

const client = await createClient({ token: process.env.GITHUB_TOKEN });
const result = await client.repos.ls('owner/repo', 'path');

// result.ok is true if successful, false if error
if (result.ok) {
  console.log(result.value);  // TypeScript knows this is RepositoryContentsResult
} else {
  console.log(result.error);   // TypeScript knows this is SdkError
}
```

## Error Types

The SDK defines 9 specific error types:

| Error | HTTP Code | Description |
|-------|-----------|-------------|
| `NotFoundError` | 404 | Repository, path, or resource not found |
| `AuthenticationError` | 401 | Invalid or missing token |
| `RateLimitError` | 403 | Primary rate limit exceeded (5,000/hour) |
| `AbuseRateLimitError` | 403 | Secondary/abuse rate limit detected |
| `PermissionError` | 403 | Token lacks required permissions |
| `ReposError` | Various | General repository operation errors |
| `SearchError` | Various | Search-specific failures |
| `AuthError` | Various | Authentication check failures |
| `ServerError` | 5xx | GitHub server errors |

## Error Structure

All errors follow a consistent structure:

```typescript
{
  name: string;           // Error type name (e.g., "NotFoundError")
  args: {
    message: string;      // Human-readable message
    statusCode?: number; // HTTP status code (when applicable)
    repo?: string;       // Repository context (when applicable)
    retryAfter?: number;  // Seconds to wait (for rate limits)
  }
}
```

## Type Guards

Use type guards for precise error handling:

```typescript
import {
  isNotFoundError,
  isRateLimitError,
  isAuthenticationError
} from '@nesalia/repofetch-sdk';

const result = await client.repos.read('owner/repo', 'file.txt');

if (!result.ok) {
  if (isNotFoundError(result.error)) {
    console.log('File not found:', result.error.args.repo);
  } else if (isRateLimitError(result.error)) {
    console.log('Rate limited, retry after:', result.error.args.retryAfter);
  } else if (isAuthenticationError(result.error)) {
    console.log('Please provide a valid GitHub token');
  } else {
    console.log('Unknown error:', result.error.args.message);
  }
}
```

## Rate Limit Handling

Two different rate limit errors:

### RateLimitError (Primary)

```typescript
{
  name: 'RateLimitError',
  args: {
    message: 'Rate limit exceeded',
    retryAfter: 3600  // Seconds until reset
  }
}
```

Use the `retryAfter` value to determine when to retry.

### AbuseRateLimitError (Secondary)

```typescript
{
  name: 'AbuseRateLimitError',
  args: {
    message: 'Abuse rate limit detected',
    // Does NOT have retryAfter - use exponential backoff
  }
}
```

Secondary limits require **exponential backoff**, not the retry-after header.

## CLI Error Output

The CLI provides human-readable errors by default, with `--json` flag for machine-readable output:

```bash
# Human-readable
repofetch ls owner/repo
# Error: Repository not found

# JSON format
repofetch ls owner/repo --json
# {"error": {"name": "NotFoundError", "message": "Not found", "args": {"repo": "owner/repo"}}}
```

## Best Practices

1. **Always check `result.ok`** before accessing `.value`
2. **Use specific error type guards** for granular handling
3. **Handle rate limits gracefully** - respect retry-after values
4. **Log error details** for debugging (include `statusCode` and `repo` context)
5. **Provide user-friendly messages** - translate error codes to human text

## Notes

- Errors are built using `@deessejs/fp` error builder pattern
- Error schemas are validated with Zod
- No exceptions are thrown during normal SDK operation
- The CLI wraps SDK errors with appropriate exit codes (1 for errors)
