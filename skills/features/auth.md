# Feature: Authentication (`auth`)

Manages GitHub authentication and provides status information.

## Command Line Usage

```bash
# Check authentication status
repofetch auth status

# Store token securely
repofetch auth set <token>

# Remove stored token
repofetch auth logout
```

## SDK Usage

```typescript
import { createClient } from '@nesalia/repofetch-sdk';

const client = await createClient({ token: process.env.GITHUB_TOKEN });
const result = await client.auth.getStatus();

if (result.ok) {
  const status = result.value;
  console.log('Authenticated:', status.authenticated);
  console.log('User:', status.user);
  console.log('Rate Limits:', status.rateLimits);
}
```

## Return Type

```typescript
interface AuthStatus {
  authenticated: boolean;
  user: string | null;         // GitHub username if authenticated
  rateLimits: RateLimitStatus;
}

interface RateLimitStatus {
  core: RateLimitInfo;         // REST API rate limit
  search: RateLimitInfo;       // Search API rate limit
  code_search: RateLimitInfo;  // Code search rate limit
  graphql: RateLimitInfo;      // GraphQL API rate limit
}

interface RateLimitInfo {
  limit: number;               // Maximum requests allowed
  remaining: number;           // Requests remaining in window
  reset: number;               // Unix timestamp when limit resets
}
```

## Token Resolution Order

The SDK resolves the authentication token in this priority order:

1. **Explicit config**: `createClient({ token: '...' })`
2. **Environment variable**: `GITHUB_TOKEN`
3. **OS Keychain**: Token stored via `setToken()`

## Secure Token Storage

Tokens are stored securely in the operating system's keychain:

```typescript
import { setToken, getToken, deleteToken } from '@nesalia/repofetch-sdk';

// Store token securely
await setToken('ghp_xxxxxxxxxxxx');

// Retrieve stored token
const token = await getToken();

// Remove stored token
await deleteToken();
```

Uses `keytar` library which interfaces with:
- **macOS**: Keychain
- **Windows**: Credential Manager
- **Linux**: libsecret

## Rate Limits

GitHub API rate limits vary by authentication level:

| Tier | Requests/Hour |
|------|---------------|
| Unauthenticated | 60 |
| Authenticated (free) | 5,000 |
| Authenticated (GitHub Pro) | 5,000 |
| GitHub Enterprise Cloud | 15,000 or 50,000 |

Search API has separate limits: 30/min for authenticated users.

## Error Handling

- Returns `AuthError` if authentication check fails
- Returns `RateLimitError` if rate limited during auth operations

## Use Cases

- Verify token is valid before making requests
- Check remaining rate limit quota
- Display user information in CLI
- Determine if operations will succeed based on rate limits

## Notes

- Rate limit reset times are Unix timestamps (multiply by 1000 for JavaScript Date)
- The `core` rate limit applies to most REST API endpoints
- Different endpoints may use different rate limit resources
