# SearchClient

**Search operations require authentication.** The GitHub Search API does not support unauthenticated requests - attempting to search without a token returns `401 Unauthorized`.

The SDK validates token presence at runtime and returns `AuthenticationError` before making any search request if no token is configured.

```typescript
// Token is REQUIRED - the SDK enforces this at runtime
const client = createClient({
  token: process.env.GITHUB_TOKEN,  // Required for search
});

const result = await client.search.search('createContext', {
  repo: 'facebook/react',
  extensions: ['ts', 'tsx'],
  limit: 20,
});

if (result.ok) {
  result.value.matches.forEach(match => {
    console.log(`${match.path}:${match.line}`);
    console.log(match.fragment);
  });
}
```

## Query Options

```typescript
interface SearchOptions {
  /** Repository in owner/repo format */
  repo?: string;

  /**
   * File extensions to search.
   * Maps to GitHub's `extension:ext` query qualifier.
   * Example: ['ts', 'tsx'] becomes `extension:ts extension:tsx`
   */
  extensions?: string[];

  /** Maximum number of results (capped at 1,000) */
  limit?: number;
}
```

## Result Cap and Incomplete Results

**Important:** The GitHub Search API has a hard cap of **1,000 total matches** per query, regardless of the `limit` parameter setting. If your query matches more than 1,000 results:

- `totalMatches` will be capped at 1,000
- `incomplete_results: true` will be returned, indicating the search index could not fully process the query

```typescript
interface SearchResult {
  query: string;
  /** Total matches found (capped at 1,000) */
  totalMatches: number;
  /** Set to true if results are incomplete due to cap */
  incomplete: boolean;
  matches: Array<{
    path: string;
    line: number;
    fragment: string;
    sourceUrl: string;
  }>;
}
```

## Rate Limits

Search has **separate rate limits** from the core API:

| Limit Type | Authenticated |
|------------|---------------|
| Search (code) | 30 requests/min |
| Code search | 30 requests/min |

Secondary rate limits also apply (see [Configuration](./configuration.md)).

## Error Types

Search operations may throw:

| Error Class | Status Code | Description |
|------------|-------------|-------------|
| `AuthenticationError` | 401 | No token provided |
| `RateLimitError` | 403 | Primary rate limit exceeded |
| `AbuseRateLimitError` | 403 | Secondary rate limit exceeded (exponential backoff required) |
| `SearchError` | 422 | Invalid query, unsupported search syntax |
| `SearchError` | 503 | Search API unavailable |

## Standalone Function Usage

For more granular control, you can use the standalone function directly:

```typescript
import { searchSearch, createContext } from '@nesalia/repofetch-sdk';

const ctx = createContext({ token: process.env.GITHUB_TOKEN });

const result = await searchSearch(ctx, 'createContext', {
  repo: 'facebook/react',
  extensions: ['ts', 'tsx'],
  limit: 20,
});
```
