# AuthClient

Check your authentication status and rate limit remaining:

```typescript
const result = await client.auth.getStatus();

if (result.ok) {
  const { authenticated, user, rateLimits } = result.value;
  console.log(`Logged in as ${user}`);
  console.log(`Core: ${rateLimits.core.remaining}/${rateLimits.core.limit} remaining`);
  console.log(`Search: ${rateLimits.search.remaining}/${rateLimits.search.limit} remaining`);
}
```

## Rate Limit Categories

GitHub has **separate rate limits** for different resource types. Each has independent limits:

```typescript
interface AuthStatus {
  authenticated: boolean;
  user: string | null;
  /** Rate limits by resource category */
  rateLimits: {
    /** Core API - 5,000 requests/hour for authenticated users */
    core: {
      limit: number;
      remaining: number;
      reset: number;  // Unix timestamp
    };
    /** Search API - 30 requests/minute for authenticated users */
    search: {
      limit: number;
      remaining: number;
      reset: number;
    };
    /** Code search API - 30 requests/minute */
    code_search: {
      limit: number;
      remaining: number;
      reset: number;
    };
    /** GraphQL API - separate limits */
    graphql: {
      limit: number;
      remaining: number;
      reset: number;
    };
  };
}
```

## Secondary Rate Limits

Beyond the primary limits above, GitHub also enforces secondary limits that can cause failures even when primary quotas are not exhausted:

- **900 points/minute** - GET=1pt, POST=5pt
- **100 concurrent requests** - Maximum simultaneous connections
- **80 content-generating requests/minute**

When secondary limits are exceeded, GitHub returns `AbuseRateLimitError` (HTTP 403). This requires **exponential backoff**, not just `retry-after`.

See [Configuration](./configuration.md) and [Error Handling](./errors.md) for details.

## Standalone Function Usage

For more granular control, you can use the standalone function directly:

```typescript
import { authGetStatus, createContext } from '@nesalia/repofetch-sdk';

const ctx = createContext({ token: process.env.GITHUB_TOKEN });

const result = await authGetStatus(ctx);
```
