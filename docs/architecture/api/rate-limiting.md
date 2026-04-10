# Rate Limiting

## Overview

GitHub REST API implements rate limiting to ensure fair usage and API stability. Understanding rate limits is critical for building reliable applications that interact with the GitHub API.

## Rate Limit Categories

GitHub uses separate rate limit categories for different types of requests:

| Category | Description |
|----------|-------------|
| `core` | All non-search REST API endpoints |
| `search` | Search endpoints (repositories, issues, etc.) |
| `code_search` | Code search endpoints |
| `graphql` | GraphQL API requests |
| `integration_manifest` | GitHub App manifest conversions |
| `dependency_snapshots` | Dependency graph submissions |
| `dependency_sbom` | SBOM requests |
| `code_scanning_upload` | SARIF file uploads |
| `actions_runner_registration` | Self-hosted runner registration |
| `scim` | SCIM API requests |

## Primary Rate Limits

Rate limits vary significantly based on authentication method:

### Unauthenticated Requests

- **60 requests per hour** per IP address
- IP-based limiting
- Used when no authentication credentials are provided

### Personal Access Token (PAT)

- **5,000 requests per hour**
- Per-token limiting
- Higher limits enable more reliable integrations

### GitHub Enterprise Cloud

- **15,000 requests per hour** for GitHub App
- **15,000 requests per hour** for approved OAuth App

### GitHub App Installation

- Base: 5,000 requests per hour
- +50 requests per hour per repository beyond 20
- +50 requests per hour per organization user beyond 20
- Maximum: 12,500 requests per hour

### GitHub Actions (GITHUB_TOKEN)

- **1,000 requests per hour** per repository
- **15,000 requests per hour** for Enterprise Cloud resources

### Git LFS

| Authentication | Requests | Objects |
|----------------|----------|---------|
| Unauthenticated | 300/min | 30,000/min |
| Authenticated | 3,000/min | 300,000/min |

## Secondary Rate Limits

Secondary limits apply to concurrent requests and resource usage:

| Limit | Value |
|-------|-------|
| Concurrent requests | 100 max (REST + GraphQL combined) |
| REST API points | 900 points/minute |
| GraphQL points | 2,000 points/minute |
| CPU time | 90 seconds per 60 seconds of real time |
| Content-generating requests | 80/minute, 500/hour |
| OAuth token requests | 2,000/hour |

### Points System

Points are consumed based on request type:

| Request Type | Points |
|--------------|--------|
| GET, HEAD, OPTIONS | 1 point |
| POST, PATCH, PUT, DELETE | 5 points |

This means authenticated requests get significantly more throughput per minute than POST requests to write endpoints.

## Checking Rate Limits

### Response Headers

Every API response includes rate limit information:

```http
x-ratelimit-limit: 5000
x-ratelimit-remaining: 4999
x-ratelimit-reset: 1704067200
x-ratelimit-used: 1
```

- `x-ratelimit-limit`: Maximum requests allowed in window
- `x-ratelimit-remaining`: Requests remaining in window
- `x-ratelimit-reset`: Unix timestamp when window resets
- `x-ratelimit-used`: Requests used in current window

### Rate Limit Endpoint

**Endpoint**: `GET /rate_limit`

Check current rate limit status without consuming from the limit.

**Important**: This endpoint does not count against primary limits but does count against secondary limits.

```bash
curl -H "Authorization: Bearer <token>" \
  "https://api.github.com/rate_limit"
```

### Response Format

```json
{
  "resources": {
    "core": {
      "limit": 5000,
      "remaining": 4999,
      "reset": 1704067200,
      "used": 1
    },
    "search": {
      "limit": 30,
      "remaining": 30,
      "reset": 1704067200,
      "used": 0
    }
  },
  "rate": {
    "limit": 5000,
    "remaining": 4999,
    "reset": 1704067200,
    "used": 1
  }
}
```

**Note**: The `rate` object is deprecated. Use the `core` object instead.

## Handling 403 Forbidden Responses

When rate limited, the API returns a 403 Forbidden response:

```json
{
  "message": "Rate limit exceeded",
  "documentation_url": "https://docs.github.com/rest/overview/rate-limiting",
  "code": "abuse_rate_limit_exceeded"
}
```

### Headers for Rate Limited Responses

When rate limited, additional headers are included:

```http
x-ratelimit-limit: 5000
x-ratelimit-remaining: 0
x-ratelimit-reset: 1704067200
x-ratelimit-flag: Abuse rate limit
retry-after: 60
```

- `retry-after`: Seconds until the limit resets (sometimes present)

### Strategies for Handling 403 Errors

1. **Check Reset Time**: Use `x-ratelimit-reset` header to calculate wait time
2. **Exponential Backoff**: When retry-after not present, use exponential backoff starting at 1 second
3. **Implement Queue**: Queue requests and process at appropriate intervals
4. **Prioritize Critical Requests**: Ensure important operations succeed first

### Example Rate Limit Handler

```javascript
async function fetchWithRateLimitHandling(url, options, retries = 3) {
  const response = await fetch(url, options);

  if (response.status === 403) {
    const resetTime = response.headers.get('x-ratelimit-reset');
    const retryAfter = response.headers.get('retry-after');

    if (retries > 0) {
      let waitTime;

      if (retryAfter) {
        waitTime = parseInt(retryAfter) * 1000;
      } else if (resetTime) {
        const resetTimestamp = parseInt(resetTime) * 1000;
        waitTime = Math.max(resetTimestamp - Date.now(), 0);
      } else {
        waitTime = 1000; // Default 1 second
      }

      // Add jitter to prevent thundering herd
      waitTime += Math.random() * 1000;
      waitTime = Math.min(waitTime, 60000); // Cap at 60 seconds

      await new Promise(resolve => setTimeout(resolve, waitTime));
      return fetchWithRateLimitHandling(url, options, retries - 1);
    }
  }

  return response;
}
```

## Best Practices

### Request Batching

Where possible, batch multiple operations into single requests to reduce point consumption.

### Caching

- Cache repository metadata locally
- Use conditional requests with `If-None-Match` and `If-Modified-Since` headers
- Cache search results for 5-10 minutes

### Conditional Requests

```bash
# Only fetch if ETag changed
curl -H "If-None-Match: <etag>" \
  -H "Authorization: Bearer <token>" \
  "https://api.github.com/repos/owner/repo"
```

Response: 304 Not Modified if unchanged.

### Monitoring Usage

Regularly monitor rate limit headers to predict when limits will be reached:

```javascript
function getRateLimitInfo(response) {
  return {
    limit: response.headers.get('x-ratelimit-limit'),
    remaining: response.headers.get('x-ratelimit-remaining'),
    reset: response.headers.get('x-ratelimit-reset'),
    resetDate: new Date(parseInt(response.headers.get('x-ratelimit-reset')) * 1000)
  };
}
```

### Proactive Rate Limiting

Implement request throttling in your application:

```javascript
class RateLimiter {
  constructor(maxRequests, windowMs) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.requests = [];
  }

  async acquire() {
    const now = Date.now();
    this.requests = this.requests.filter(t => t > now - this.windowMs);

    if (this.requests.length >= this.maxRequests) {
      const waitTime = this.requests[0] - (now - this.windowMs);
      await new Promise(resolve => setTimeout(resolve, waitTime));
      return this.acquire();
    }

    this.requests.push(now);
  }
}
```

---

## For Repofetch

1. **Always Authenticate**: Use a PAT to get 5,000 requests/hour vs 60 unauthenticated
2. **Monitor Headers**: Track remaining requests and reset time
3. **Handle 403 Gracefully**: Implement exponential backoff
4. **Cache Aggressively**: Repository structure changes infrequently
5. **Search Cautiously**: Search has stricter 10-30 requests/minute limits
6. **Use Secondary Limits Awareness**: Even with remaining primary quota, secondary limits may apply
