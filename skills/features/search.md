# Feature: Code Search (`search.search`)

Searches for code within a GitHub repository using GitHub's Search API.

## Command Line Usage

```bash
repofetch search "<query>" -r <owner/repo> [options]

Options:
  -e, --ext <extension>    Filter by file extension (can be used multiple times)
  --limit <number>         Maximum results to return (default: 30)
```

## SDK Usage

```typescript
import { createClient } from '@nesalia/repofetch-sdk';

const client = await createClient({ token: process.env.GITHUB_TOKEN });
const result = await client.search.search('useState', {
  repo: 'facebook/react',
  ext: ['ts', 'tsx'],
  limit: 50
});

if (result.ok) {
  console.log(`Found ${result.value.totalMatches} matches`);
  for (const match of result.value.matches) {
    console.log(`${match.path}:${match.line}`);
    console.log(`  ${match.fragment}`);
  }
}
```

## Return Type

```typescript
interface SearchResult {
  query: string;           // Original search query
  totalMatches: number;    // Total matches found (may be incomplete)
  incomplete: boolean;     // Whether results were truncated
  matches: SearchMatch[];
}

interface SearchMatch {
  path: string;           // File path containing the match
  line: number | null;    // Line number (null for matches across multiple lines)
  fragment: string;      // Code snippet around the match
  sourceUrl: string;      // Direct link to the file on GitHub
}
```

## GitHub API Endpoint

```
GET /search/code?q=<query>+repo:<owner/repo>
```

## Search Query Syntax

GitHub search supports various query qualifiers:

| Qualifier | Example | Description |
|-----------|---------|-------------|
| `repo:` | `repo:facebook/react` | Search within specific repository |
| `extension:` | `extension:ts` | Filter by file extension |
| `path:` | `path:src` | Search within specific path |
| `language:` | `language:typescript` | Filter by programming language |
| `size:` | `size:>1000` | Files larger than specified size |
| `filename:` | `filename:package.json` | Exact file name match |

## Error Handling

- Returns `AuthenticationError` if no token is provided (search requires auth)
- Returns `RateLimitError` if rate limited (search has lower limits: 30/min for unauthenticated)
- Returns `SearchError` for invalid query syntax or unsupported parameters
- Returns `AbuseRateLimitError` for secondary rate limits

## Rate Limits

GitHub Search API has stricter rate limits:
- **Authenticated**: 30 requests per minute
- **Unauthenticated**: 10 requests per minute

## Use Cases

- Find usage of a function or variable
- Locate files matching a pattern
- Search for specific implementations
- Find all files with a certain extension in a repo

## Notes

- Search is performed using GitHub's code search (not full-text search)
- Results are ranked by relevance
- The `incomplete` flag indicates if GitHub couldn't return all results
- `fragment` shows context around the match (may be truncated)
