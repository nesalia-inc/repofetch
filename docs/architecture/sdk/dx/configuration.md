# Configuration

## GitHubClientConfig

```typescript
interface GitHubClientConfig {
  /**
   * GitHub Personal Access Token.
   * 
   * **Required for search operations.** Search endpoints do not support
   * unauthenticated requests and will return 401 Unauthorized without a token.
   * 
   * For repository read operations on public repos, a token is optional but
   * recommended for higher rate limits.
   */
  token?: string;

  /** Base URL for GitHub Enterprise instances. Defaults to github.com. */
  baseUrl?: string;

  /** Custom fetch implementation for testing or middleware injection. */
  fetch?: typeof fetch;
}
```

## Environment Variable

The token can be supplied via the `GITHUB_TOKEN` environment variable. When no token is provided in the config, the SDK checks `process.env.GITHUB_TOKEN`.

```typescript
const client = createClient({
  // Token can also be set via GITHUB_TOKEN env var
  // token: process.env.GITHUB_TOKEN
});
```

## GitHub Enterprise

To target a GitHub Enterprise instance:

```typescript
const client = createClient({
  token: 'your-enterprise-token',
  baseUrl: 'https://github.mycompany.com/api/v3',
});
```

## Rate Limits

GitHub enforces complex rate limiting with multiple limit types:

### Primary Rate Limits

| Auth | Limit |
|------|-------|
| Unauthenticated | 60 requests/hour (IP-based) |
| Authenticated (PAT) | 5,000 requests/hour (core) |

### Secondary Rate Limits (also apply)

- **900 points/minute** - GET requests cost 1 point, POST requests cost 5 points
- **100 concurrent requests** - Maximum simultaneous connections
- **80 content-generating requests/minute** - Requests that create/modify data

When secondary limits are exceeded, GitHub returns `AbuseRateLimitError` (HTTP 403 with code `abuse_rate_limit_exceeded`). This requires **exponential backoff** (not just retry-after), with progressively longer wait times.

See [API Rate Limiting](../../api/rate-limiting.md) for full details.

## Token Requirements by Operation

| Operation | Token Required? | Notes |
|-----------|----------------|-------|
| `repos.ls()` | No | Works on public repos without token |
| `repos.read()` | No | Works on public repos without token |
| `repos.getMetadata()` | No | Works on public repos without token |
| `tree.getTree()` | No | Works on public repos without token |
| `search.search()` | **Yes** | Returns `AuthenticationError` if no token set |
| `auth.getStatus()` | No | Works without token |

```typescript
// Repository reads work without token
const client = createClient();

// Search REQUIRES authentication - will return AuthenticationError if no token
const searchResult = await client.search.search('query', { repo: 'owner/repo' });
// Returns AuthenticationError if no token is set
```
