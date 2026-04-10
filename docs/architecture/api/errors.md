# Error Codes and Handling

## Overview

GitHub REST API returns structured error responses that include error codes, messages, and documentation URLs. Understanding these errors is essential for building robust applications.

## Error Response Format

All error responses follow a consistent structure:

```json
{
  "message": "Human-readable error message",
  "documentation_url": "https://docs.github.com/rest/...",
  "code": "error_code",
  "status": "HTTP status code"
}
```

Some errors include additional fields:

```json
{
  "message": "Validation failed",
  "documentation_url": "https://docs.github.com/rest/repos/contents",
  "errors": [
    {
      "field": "content",
      "message": "required field missing"
    }
  ]
}
```

## HTTP Status Codes

### 400 Bad Request

The request is malformed or contains invalid parameters.

```json
{
  "message": "Invalid request parameters",
  "documentation_url": "https://docs.github.com/rest",
  "code": "bad_request"
}
```

**Common Causes**:
- Missing required parameters
- Invalid parameter types
- Malformed JSON body
- Invalid Accept header

**Handling**: Review request parameters and ensure proper formatting.

### 401 Unauthorized

Authentication is required or credentials are invalid.

```json
{
  "message": "Requires authentication",
  "documentation_url": "https://docs.github.com/rest",
  "code": "unauthorized"
}
```

**Common Causes**:
- No authentication credentials provided
- Invalid or expired token
- Malformed Authorization header

**Handling**:
- Verify token is valid and not expired
- Check Authorization header format: `Bearer <token>`
- For fine-grained PATs, verify token has necessary permissions

### 403 Forbidden

The request is understood but access is denied.

```json
{
  "message": "Forbidden",
  "documentation_url": "https://docs.github.com/rest",
  "code": "forbidden"
}
```

**Variations**:

#### Resource Not Accessible to Token
```json
{
  "message": "Resource not accessible to personal access token",
  "documentation_url": "https://docs.github.com/rest",
  "code": "resource_not_accessible_to_token"
}
```

#### Abuse Rate Limit
```json
{
  "message": "You have exceeded a secondary rate limit",
  "documentation_url": "https://docs.github.com/rest/overview/rate-limiting",
  "code": "abuse_rate_limit_exceeded"
}
```

**Common Causes**:
- Token lacks required permissions/scopes
- Rate limit exceeded
- Abuse detection triggered
- Repository is private and token lacks access

**Handling**:
1. Verify token has appropriate permissions for the resource
2. Check rate limit headers (`x-ratelimit-remaining`)
3. If abuse rate limit, implement exponential backoff
4. For private repos, ensure PAT has `repo` scope

### 404 Not Found

The requested resource does not exist or is not accessible.

```json
{
  "message": "Not Found",
  "documentation_url": "https://docs.github.com/rest/repos/contents",
  "code": "not_found"
}
```

**Common Causes**:
- Repository does not exist
- Incorrect owner/repo name
- File or path does not exist
- Resource deleted or moved
- No access to private repository

**Handling**:
- Verify repository exists and name is correct
- Check for case sensitivity in owner/repo names
- Ensure token has access to private repositories
- Handle moved or renamed repositories

### 409 Conflict

The request conflicts with the current state of the resource.

```json
{
  "message": "Tree Not Found",
  "documentation_url": "https://docs.github.com/rest/git/trees",
  "code": "tree_not_found"
}
```

**Common Causes**:
- SHA reference does not exist
- Branch already exists (for create operations)
- File already exists (when trying to create)
- Merge conflict

**Handling**:
- Verify SHA references are correct
- For create operations, check if resource already exists
- For Git operations, ensure base branch is up to date

### 410 Gone

The resource has been permanently deleted.

```json
{
  "message": "Gone",
  "documentation_url": "https://docs.github.com/rest",
  "code": "gone"
}
```

**Common Causes**:
- Repository deleted
- Branch deleted
- Release deleted

**Handling**: Update references and inform users the resource no longer exists.

### 415 Unsupported Media Type

The request Content-Type is not supported.

```json
{
  "message": "Unsupported Media Type",
  "documentation_url": "https://docs.github.com/rest",
  "code": "wrong_content_type"
}
```

**Handling**: Ensure `Content-Type: application/json` header is set for request bodies.

### 422 Unprocessable Entity

The request is valid but cannot be processed.

```json
{
  "message": "Validation Failed",
  "documentation_url": "https://docs.github.com/rest/repos/contents",
  "code": "validation_failed",
  "errors": [
    {
      "field": "content",
      "message": "required field missing"
    }
  ]
}
```

**Common Causes**:
- Missing required fields
- Invalid field values
- Commit message too short
- Invalid SHA reference

**Handling**: Review the `errors` array for specific validation failures.

### 429 Too Many Requests

Too many requests in a given time period.

```json
{
  "message": "Rate limit exceeded",
  "documentation_url": "https://docs.github.com/rest/overview/rate-limiting",
  "code": "rate_limit_exceeded"
}
```

**Handling**:
1. Check `retry-after` header
2. Wait the specified time before retrying
3. Implement request queuing

### 500 Internal Server Error

GitHub server-side error.

```json
{
  "message": "Internal Server Error",
  "documentation_url": "https://docs.github.com/rest",
  "code": "server_error"
}
```

**Common Causes**:
- GitHub service disruption
- Temporary outage
- Maintenance

**Handling**:
- Wait and retry with exponential backoff
- Check GitHub Status page (https://www.githubstatus.com)
- Implement circuit breaker pattern

### 503 Service Unavailable

GitHub service temporarily unavailable.

```json
{
  "message": "Service Unavailable",
  "documentation_url": "https://docs.github.com/rest",
  "code": "service_unavailable"
}
```

**Handling**:
- Retry after a delay
- Check GitHub Status page
- Implement exponential backoff with maximum retry attempts

## Error Handling Strategies

### Retry Logic

```javascript
async function fetchWithRetry(url, options, maxRetries = 3) {
  const response = await fetch(url, options);

  // Don't retry client errors (except 429 and 500+)
  if (response.status >= 400 && response.status < 500 && response.status !== 429) {
    return response;
  }

  if (response.status >= 500 || response.status === 429) {
    if (maxRetries > 0) {
      let retryAfter = options.retryAfter;

      if (response.status === 429) {
        retryAfter = response.headers.get('retry-after');
      }

      const delay = retryAfter
        ? parseInt(retryAfter) * 1000
        : Math.min(1000 * Math.pow(2, 3 - maxRetries), 60000);

      await new Promise(resolve => setTimeout(resolve, delay));
      return fetchWithRetry(url, options, maxRetries - 1);
    }
  }

  return response;
}
```

### Comprehensive Error Parser

```javascript
function parseGitHubError(response, data) {
  const error = {
    status: response.status,
    code: data.code || 'unknown',
    message: data.message || 'Unknown error',
    documentationUrl: data.documentation_url,
    errors: data.errors || []
  };

  switch (response.status) {
    case 401:
      error.category = 'authentication';
      error.action = 'Verify your token is valid and has necessary permissions';
      break;
    case 403:
      if (error.code === 'abuse_rate_limit_exceeded') {
        error.category = 'rate_limit';
        error.action = 'Wait before retrying, use exponential backoff';
      } else if (error.code === 'resource_not_accessible_to_token') {
        error.category = 'permissions';
        error.action = 'Grant appropriate permissions to your token';
      } else {
        error.category = 'access';
        error.action = 'Verify token has access to this resource';
      }
      break;
    case 404:
      error.category = 'not_found';
      error.action = 'Verify resource exists and name is correct';
      break;
    case 422:
      error.category = 'validation';
      error.action = 'Fix validation errors: ' + error.errors.map(e => e.message).join(', ');
      break;
    case 429:
      error.category = 'rate_limit';
      error.action = 'Wait for retry-after period';
      break;
    case 500:
    case 503:
      error.category = 'server';
      error.action = 'Retry with exponential backoff';
      break;
    default:
      error.category = 'unknown';
  }

  return error;
}
```

### Circuit Breaker Pattern

```javascript
class CircuitBreaker {
  constructor(fn, options = {}) {
    this.fn = fn;
    this.failureThreshold = options.failureThreshold || 5;
    this.successThreshold = options.successThreshold || 2;
    this.timeout = options.timeout || 60000;
    this.state = 'closed';
    this.failures = 0;
    this.successes = 0;
    this.nextAttempt = Date.now();
  }

  async call(...args) {
    if (this.state === 'open') {
      if (Date.now() >= this.nextAttempt) {
        this.state = 'half-open';
      } else {
        throw new Error('Circuit breaker is open');
      }
    }

    try {
      const result = await this.fn(...args);
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  onSuccess() {
    this.failures = 0;
    if (this.state === 'half-open') {
      this.successes++;
      if (this.successes >= this.successThreshold) {
        this.state = 'closed';
        this.successes = 0;
      }
    }
  }

  onFailure() {
    this.failures++;
    this.successes = 0;
    if (this.failures >= this.failureThreshold) {
      this.state = 'open';
      this.nextAttempt = Date.now() + this.timeout;
    }
  }
}
```

## Common Error Scenarios

### Private Repository Access

```javascript
// 403 when accessing private repo
async function getPrivateRepo(owner, repo, token) {
  const response = await fetch(
    `https://api.github.com/repos/${owner}/${repo}`,
    { headers: { 'Authorization': `Bearer ${token}` } }
  );

  if (response.status === 403) {
    const data = await response.json();
    if (data.code === 'resource_not_accessible_to_token') {
      throw new Error(`Token lacks access to private repository ${owner}/${repo}`);
    }
  }

  return response.json();
}
```

### Rate Limited Search

```javascript
// 403 when search rate limited
async function searchWithLimitHandling(query) {
  const response = await fetch(
    `https://api.github.com/search/repositories?q=${encodeURIComponent(query)}`,
    { headers: { 'Authorization': `Bearer ${token}` } }
  );

  if (response.status === 403) {
    const data = await response.json();
    if (data.code === 'abuse_rate_limit_exceeded') {
      // Wait and retry
      await new Promise(r => setTimeout(r, 60000));
      return searchWithLimitHandling(query);
    }
  }

  return response.json();
}
```

### File Not Found in Repository

```javascript
// 404 when file doesn't exist
async function getFileContent(owner, repo, path, ref) {
  const url = ref
    ? `https://api.github.com/repos/${owner}/${repo}/contents/${path}?ref=${ref}`
    : `https://api.github.com/repos/${owner}/${repo}/contents/${path}`;

  const response = await fetch(url, {
    headers: { 'Authorization': `Bearer ${token}` }
  });

  if (response.status === 404) {
    const data = await response.json();
    if (data.code === 'not_found') {
      throw new Error(`File not found: ${path}`);
    }
  }

  return response.json();
}
```

---

## For Repofetch

1. **Authentication Errors**: Catch 401 and verify token configuration
2. **Access Denied**: Handle 403 for private repos without access
3. **Not Found**: Gracefully handle missing files or repositories
4. **Rate Limiting**: Implement retry with backoff for 429/403 abuse errors
5. **Server Errors**: Retry 500/503 with circuit breaker
6. **Validation**: Parse 422 errors to show specific field issues
7. **Logging**: Log error codes for debugging API integration issues
