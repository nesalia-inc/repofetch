# Authentication

## Overview

Authentication is required for most GitHub REST API endpoints. GitHub provides multiple authentication methods, with Personal Access Tokens (PATs) being the recommended approach for most applications.

## Authentication Methods

### Personal Access Tokens (PAT)

Personal Access Tokens are the recommended authentication method for personal use, integrations, and applications.

**Authorization Header**:
```http
Authorization: Bearer <your-token>
# or
Authorization: token <your-token>
```

For JWTs, you must use `Authorization: Bearer`.

**Types**:

1. **Fine-grained Personal Access Tokens**
   - Require specific permissions at resource owner level
   - Authorized during token creation
   - Support for organizations with SAML SSO
   - Recommended over classic PATs

2. **Classic Personal Access Tokens**
   - Require specific scopes for each endpoint
   - May require separate authorization for SAML SSO organizations
   - Compatible with older integrations

### GitHub Apps

GitHub Apps provide scoped access with specific permissions.

**Authentication**:
```http
Authorization: Bearer <app-token>
# or for JWT
Authorization: Bearer <jwt>
```

GitHub Apps use:
- JWT authentication for app-level access
- Installation access tokens for repository-level operations
- Basic authentication with client ID and client secret for app creation

### GitHub Actions (GITHUB_TOKEN)

For automation within GitHub Actions workflows:

```yaml
permissions:
  contents: read
  issues: read
```

The `GITHUB_TOKEN` is available in workflow runs without explicit creation.

**Important**: GitHub recommends using `GITHUB_TOKEN` via the `permissions` key rather than creating separate tokens.

### Unsupported Methods

Authentication with username and password is not supported by the GitHub REST API.

## Personal Access Token Setup

### Required Scopes

Scopes limit access to specific resources. The `repo` scope grants full repository access.

| Scope | Access |
|-------|--------|
| `repo` | Full repository access (private and public) |
| `repo:status` | Read/write commit status |
| `read:user` | Read user profile data |
| `read:org` | Read organization membership |
| `workflow` | GitHub Actions workflows |

### Fine-grained PAT Permissions

Fine-grained PATs require selecting specific permissions:

**Repository Permissions**:
- Contents: Read and write
- Metadata: Read-only (always included)
- Issues: Read, write, or none
- Pull requests: Read, write, or none
- And more...

### Creating a Classic PAT

1. Go to GitHub Settings > Developer settings > Personal access tokens
2. Click "Generate new token (classic)"
3. Select required scopes
4. Generate and copy the token

**Note**: Classic PATs with SAML SSO require separate authorization.

## Token Security Best Practices

1. **Store securely**: Never commit tokens to version control
   - Use environment variables
   - Use secret management tools
   - Never log tokens

2. **Use minimal scopes**: Only request scopes needed

3. **Rotate regularly**: Rotate tokens periodically

4. **Monitor usage**: Review token audit logs

5. **Use fine-grained PATs**: When possible, use fine-grained PATs with specific permissions

6. **Set expiration**: Use tokens with expiration dates

## Using Environment Variables

### Bash/Zsh
```bash
export GITHUB_TOKEN="ghp_xxxxxxxxxxxx"
```

### Windows Command Prompt
```cmd
set GITHUB_TOKEN=ghp_xxxxxxxxxxxx
```

### Windows PowerShell
```powershell
$env:GITHUB_TOKEN="ghp_xxxxxxxxxxxx"
```

### .env file (with dotenv)
```
GITHUB_TOKEN=ghp_xxxxxxxxxxxx
```

## Making Authenticated Requests

### cURL

```bash
curl -L -H "Authorization: Bearer $GITHUB_TOKEN" \
  "https://api.github.com/repos/owner/repo/contents"
```

### JavaScript/Fetch

```javascript
const response = await fetch('https://api.github.com/repos/owner/repo/contents', {
  headers: {
    'Authorization': `Bearer ${process.env.GITHUB_TOKEN}`,
    'Accept': 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28'
  }
});
```

### Python/Requests

```python
import requests

headers = {
    'Authorization': f'Bearer {os.environ.get("GITHUB_TOKEN")}',
    'Accept': 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28'
}

response = requests.get(
    'https://api.github.com/repos/owner/repo/contents',
    headers=headers
)
```

### TypeScript

```typescript
const response = await fetch('https://api.github.com/repos/owner/repo/contents', {
  headers: {
    'Authorization': `Bearer ${process.env.GITHUB_TOKEN}`,
    'Accept': 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28'
  }
});
```

## Authentication for Repofetch

For a repository fetching tool like repofetch, the authentication requirements depend on the use case:

### Public Repository Only

For public repositories only:
```typescript
const token = process.env.GITHUB_TOKEN; // Optional but increases rate limit
```

With just `public_repo` scope or no scope for public repos.

### Private Repository Access

For private repositories:
```typescript
const token = process.env.GITHUB_TOKEN; // Required
```

Requires `repo` scope for full private repo access.

### Recommended Configuration

```typescript
// config.ts
export function getGitHubToken(): string {
  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    throw new Error('GITHUB_TOKEN environment variable is required');
  }
  return token;
}

export function getAuthHeaders(): Record<string, string> {
  return {
    'Authorization': `Bearer ${getGitHubToken()}`,
    'Accept': 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28'
  };
}
```

### Rate Limit Impact

| Token Type | Rate Limit |
|------------|------------|
| No token | 60 requests/hour |
| PAT (authenticated) | 5,000 requests/hour |

**Recommendation**: Always use a token to avoid rate limiting during normal usage.

## SAML SSO Organizations

### Fine-grained PATs
Authorized during token creation. No additional steps needed.

### Classic PATs
Require separate authorization for SAML SSO organizations:

1. Generate the token
2. Authorize for specific organizations via GitHub Settings
3. Each organization must approve the token

## GitHub App Authentication

For GitHub Apps, authentication involves two steps:

### 1. Generate JWT

```javascript
import jwt from 'jsonwebtoken';

const payload = {
  iat: Math.floor(Date.now() / 1000),
  exp: Math.floor(Date.now() / 1000) + 60,
  iss: process.env.GITHUB_APP_ID
};

const jwtToken = jwt.sign(payload, privateKey, { algorithm: 'RS256' });
```

### 2. Exchange JWT for Installation Token

```bash
curl -L -X POST \
  -H "Authorization: Bearer $JWT" \
  -H "Accept: application/vnd.github+json" \
  "https://api.github.com/app/installations/{installation_id}/access_tokens"
```

Returns an installation access token valid for 1 hour.

## Conditional Requests with Authentication

Combine authentication with conditional requests for efficiency:

```typescript
async function fetchRepositoryEtag(owner: string, repo: string): Promise<string | null> {
  const response = await fetch(
    `https://api.github.com/repos/${owner}/${repo}`,
    {
      headers: {
        ...getAuthHeaders(),
        'If-None-Match': storedEtags.get(`${owner}/${repo}`) || ''
      }
    }
  );

  if (response.status === 304) {
    return null; // Not modified
  }

  const etag = response.headers.get('ETag');
  if (etag) {
    storedEtags.set(`${owner}/${repo}`, etag);
  }

  return etag;
}
```

## Error Handling for Authentication

```typescript
interface AuthError {
  status: number;
  code: string;
  message: string;
}

async function handleAuthError(response: Response): Promise<AuthError> {
  if (response.status === 401) {
    const data = await response.json();
    return {
      status: 401,
      code: data.code,
      message: 'Authentication required. Set GITHUB_TOKEN environment variable.'
    };
  }

  if (response.status === 403) {
    const data = await response.json();
    if (data.code === 'resource_not_accessible_to_token') {
      return {
        status: 403,
        code: data.code,
        message: 'Token lacks permission to access this repository.'
      };
    }
  }

  throw new Error(`Unexpected auth error: ${response.status}`);
}
```

---

## For Repofetch

1. **Environment Variable**: Store token in `GITHUB_TOKEN` environment variable
2. **Required Scope**: `repo` scope for private repos, `public_repo` for public only
3. **Fine-grained Recommended**: Use fine-grained PATs with minimum permissions
4. **Rate Limit**: Authenticated requests get 5,000 requests/hour vs 60 unauthenticated
5. **Headers**: Always include Authorization, Accept, and X-GitHub-Api-Version headers
6. **SAML**: If accessing org repos with SAML SSO, use fine-grained PATs or authorize classic PATs
7. **Security**: Never hardcode tokens; use environment variables or secret management
