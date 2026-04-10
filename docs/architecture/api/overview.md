# GitHub REST API Overview

## Introduction

The GitHub REST API provides programmatic access to manage repositories, issues, pull requests, organizations, and more. The API is described in an OpenAPI-compliant specification and follows standard HTTP conventions.

**Base URL**: `https://api.github.com`

## API Versions

GitHub introduces breaking changes with each REST API version. When making requests, you can specify the API version via the `X-GitHub-Api-Version` header:

```
GITHUB_API_VERSION: 2022-11-28
```

If no version is specified, the default version is used. You should always pin to a specific API version to ensure compatibility with your integration.

## Authentication

GitHub supports multiple authentication methods for the REST API:

### Personal Access Tokens (PAT)

Personal Access Tokens are the recommended authentication method for most integrations.

```http
Authorization: Bearer <your-token>
# or
Authorization: token <your-token>
```

For JWTs, you must use `Authorization: Bearer`.

**Types**:
- **Fine-grained PATs**: Require specific permissions and are authorized during token creation
- **Classic PATs**: Require specific scopes for each endpoint

If using a classic PAT with a SAML SSO organization, separate authorization is required.

### GitHub Apps

GitHub Apps use basic authentication with a client ID and client secret. They require specific permissions and are automatically authorized for SAML SSO.

### GitHub Actions

For GitHub Actions workflows, use the built-in `GITHUB_TOKEN` via the `permissions` key:

```yaml
permissions:
  contents: read
```

Authentication with username and password is not supported.

## Rate Limits

Rate limits vary based on authentication type:

| Authentication | Limit |
|---------------|-------|
| Unauthenticated | 60 requests/hour (IP-based) |
| Personal Access Token | 5,000 requests/hour |
| GitHub App (Enterprise Cloud) | 15,000 requests/hour |
| OAuth App (Enterprise Cloud) | 15,000 requests/hour |
| GitHub App Installation | 5,000 + 50/hour per repo (max 12,500) |
| GITHUB_TOKEN in Actions | 1,000 requests/hour per repo |

**Secondary Limits**:
- 100 concurrent requests maximum
- 900 points per minute for REST API endpoints
- 80 content-generating requests per minute
- 500 content-generating requests per hour

Points system:
- GET/HEAD/OPTIONS: 1 point
- POST/PATCH/PUT/DELETE: 5 points

## Pagination

The GitHub REST API uses pagination for endpoints that return lists. Two pagination methods are supported:

### Page-Based Pagination

Use `page` and `per_page` parameters:

```
GET /repos/{owner}/{repo}/contents?per_page=100&page=1
```

Maximum `per_page` value varies by endpoint (commonly 30-100).

### Cursor-Based Pagination

Use `per_page` and `page` parameters with opaque cursor values returned in response headers:

```
GET /search/repositories?q=tetris&per_page=100&page=2
```

For cursor-based pagination, the `Link` header contains `rel="next"`, `rel="prev"`, etc.

## API Response Format

All API responses are JSON. Some endpoints support alternative media types:

- `application/vnd.github.raw+json` - Raw content
- `application/vnd.github+json` - Default JSON
- `application/vnd.github.text+json` - Plain text

## Timezone Support

Some endpoints support specifying timezone for date parameters using ISO 8601 format or cron-style syntax.

## CORS and JSONP

The API supports CORS for cross-origin requests and JSONP for legacy browser integrations.

## Headers

Common headers in API responses:

| Header | Description |
|--------|-------------|
| `x-ratelimit-limit` | Maximum requests allowed in the current window |
| `x-ratelimit-remaining` | Requests remaining in the current window |
| `x-ratelimit-reset` | Unix timestamp when the rate limit resets |
| `x-ratelimit-used` | Requests used in the current window |
| `Link` | Pagination links (contains `next`, `prev`, `first`, `last`) |

## SDKs and Libraries

Official Octokit libraries are available for JavaScript and Ruby. Third-party libraries exist for many other languages.

---

## For Repofetch

For a repository fetching tool like repofetch, you will primarily use:

1. **Authentication**: Configure a Personal Access Token (PAT) with `repo` scope for private repositories or `public_repo` for public-only access
2. **Rate Limits**: Authenticated requests get 5,000 requests/hour vs 60 for unauthenticated
3. **Pagination**: Use page-based pagination for repository listing endpoints
4. **Endpoints of Interest**:
   - `GET /repos/{owner}/{repo}/contents/{path}` - Fetch file/directory contents
   - `GET /repos/{owner}/{repo}` - Repository metadata
   - `GET /search/repositories` - Search for repositories
   - `GET /search/code` - Search within code
