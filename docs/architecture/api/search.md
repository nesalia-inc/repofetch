# GitHub Search API

## Overview

The GitHub Search API provides powerful search capabilities across repositories, code, issues, and more. It uses a distinct rate limit system from the core API and supports complex query syntax.

**Base URL**: `https://api.github.com/search`

## Rate Limits

Search endpoints have separate rate limits from the core API:

| Endpoint | Authenticated | Unauthenticated |
|----------|--------------|-----------------|
| `/search/repositories` | 30 requests/min | 10 requests/min |
| `/search/code` | 10 requests/min | 10 requests/min |
| `/search/issues` | 30 requests/min | 10 requests/min |

## Search Repositories

**Endpoint**: `GET /search/repositories`

Searches repositories by keywords, language, size, and other criteria.

### Parameters

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `q` | string | Yes | Search query with qualifiers |
| `sort` | string | No | Sort field: `stars`, `forks`, `help-wanted-issues`, `updated` |
| `order` | string | No | `desc` (default) or `asc` |
| `per_page` | integer | No | Results per page (1-100, default 30) |
| `page` | integer | No | Page number (default 1) |

### Query Qualifiers for Repositories

#### Text Search Qualifiers
- `in:name` - Search in repository name
- `in:description` - Search in description
- `in:readme` - Search in README content
- `in:topics` - Search in repository topics

#### Owner and Scope Qualifiers
- `user:username` - Search within user's repositories
- `org:orgname` - Search within organization
- `repo:owner/name` - Search specific repository

#### Metric Qualifiers
- `stars:>n` - More than n stars
- `forks:>n` - More than n forks
- `followers:>n` - More than n followers
- `size:n` - Repository size in KB

#### Date Qualifiers
- `created:YYYY-MM-DD` - Created after/before date
- `pushed:YYYY-MM-DD` - Last push after/before date
- Supports `>`, `<`, and range operators

#### Language and Content Qualifiers
- `language:JavaScript` - Filter by language
- `topic:topicname` - Filter by topic
- `topics:n` - Number of topics
- `license:license-keyword` - License type

#### Status Qualifiers
- `is:public` - Public repositories
- `is:private` - Private repositories
- `is:archived` - Archived repositories
- `is:mirror` - Mirror repositories
- `is:template` - Template repositories
- `archived:true/false` - Archive status
- `mirror:true/false` - Mirror status

#### Fork Qualifiers
- `fork:true` - Include forks
- `fork:only` - Only forks

#### Special Qualifiers
- `good-first-issues:>n` - Has good-first-issue labels
- `help-wanted-issues:>n` - Has help-wanted labels
- `has:funding-file` - Has FUNDING.yml
- `has:readme` - Has README

### Example Queries

```
# Popular Tetris games in JavaScript
q=tetris+language:javascript&sort=stars&order=desc

# Large repositories recently updated
q=size:>10000+pushed:>2024-01-01

# Repositories with good first issues
q=good-first-issues:>5+language:python

# Forks of a specific repo
q=repo:owner/original+fork:true
```

### Response Format

```json
{
  "total_count": 12345,
  "incomplete_results": false,
  "items": [
    {
      "id": 123456789,
      "name": "repository-name",
      "full_name": "owner/repository-name",
      "owner": {
        "login": "owner",
        "id": 123456,
        "avatar_url": "https://..."
      },
      "private": false,
      "description": "Repository description",
      "fork": false,
      "url": "https://api.github.com/repos/owner/repository-name",
      "stargazers_count": 1000,
      "forks_count": 100,
      "language": "JavaScript",
      "created_at": "2023-01-01T00:00:00Z",
      "pushed_at": "2024-01-01T00:00:00Z",
      "topics": ["topic1", "topic2"],
      "default_branch": "main"
    }
  ]
}
```

## Search Code

**Endpoint**: `GET /search/code`

Searches for code within repositories.

### Parameters

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `q` | string | Yes | Search query (requires at least one search term) |
| `sort` | string | No | Sort field: only `indexed` (recency) |
| `order` | string | No | `desc` (default) or `asc` |
| `per_page` | integer | No | Results per page (1-100, default 30) |
| `page` | integer | No | Page number (default 1) |

### Query Qualifiers for Code

#### Location Qualifiers
- `in:file` - Search in file contents (default)
- `in:path` - Search in file paths
- `path:/` - Root-level files only
- `path:directory` - Files in specific directory

#### Scope Qualifiers
- `user:username` - Search in user's repositories
- `org:orgname` - Search in organization
- `repo:owner/name` - Search in specific repository

#### File Attribute Qualifiers
- `language:LANGUAGE` - Programming language
- `size:n` - File size in bytes
- `filename:name` - Exact filename match
- `extension:ext` - File extension

### Example Queries

```
# Find addClass in jQuery JavaScript files
q=addClass+in:file+language:js+repo:jquery/jquery

# Root-level package.json files
q=filename:package.json+path:/

# TypeScript files with specific content
q=async+function+language:typescript+org:myorg
```

### Important Restrictions

1. **Default Branch Only**: Only the default branch is searched
2. **File Size Limit**: Files must be under 384 KB
3. **Minimum Search Term**: At least one search term required (except `filename` searches)
4. **No Wildcards**: Special characters (`. , : ; / \ ' " = * ! ? # $ & + ^ | ~ < > ( ) { } [ ]`) cannot be used as wildcards
5. **Fork Search**: Forked repositories searchable only if they have more stars than parent and have pushed commits

### Response Format

```json
{
  "total_count": 100,
  "incomplete_results": false,
  "items": [
    {
      "name": "file.js",
      "path": "src/file.js",
      "sha": "abc123...",
      "repository": {
        "id": 123,
        "name": "repo",
        "full_name": "owner/repo",
        "description": "..."
      },
      "score": 1.0,
      "file_size": 1024,
      "language": "JavaScript",
      "last_modified_at": "2024-01-01T00:00:00Z"
    }
  ]
}
```

## Limitations and Restrictions

| Aspect | Limit |
|--------|-------|
| Query length | 256 characters maximum |
| AND/OR/NOT operators | 5 maximum per query |
| Searchable repositories | 4,000 maximum |
| Total results per search | 1,000 maximum |
| Code search file size | 384 KB maximum |
| Code search branch | Default branch only |

**Important**: When `incomplete_results` is `true`, the search results are incomplete and do not cover all matching repositories.

## Secondary Rate Limits

Search endpoints have additional secondary limits beyond the per-minute rate limits:

- Maximum 1,000 results per query (enforced via `total_count`)
- Search results may be truncated if the search index is overwhelmed

## Text Match Metadata

To receive text match information, use the `application/vnd.github.text-match+json` Accept header:

```bash
curl -H "Accept: application/vnd.github.text-match+json" \
  -H "Authorization: Bearer <token>" \
  "https://api.github.com/search/repositories?q=tetris"
```

This returns `text_matches` array with match details in the response.

---

## For Repofetch

The Search API is useful for discovering repositories:

1. **Finding Repositories**: Use `/search/repositories` to search for repositories by topic, language, or keyword
2. **Rate Limit Handling**: Separate 10-30 requests/minute limits require careful usage
3. **No Code Search for Most Users**: Code search across all public repositories requires sign-in

### Example: Find Popular TypeScript Repositories

```bash
curl -H "Authorization: Bearer <token>" \
  "https://api.github.com/search/repositories?q=language:typescript+stars:>100&sort=stars&per_page=10"
```

### Example: Search for Specific Files

```bash
curl -H "Authorization: Bearer <token>" \
  "https://api.github.com/search/code?q=filename:package.json+path:/+repo:owner/repo"
```

### Caching Considerations

- Search results are indexed results, not real-time data
- Results may lag behind actual repository state
- Consider caching search results for 5-10 minutes
- Use `pushed` qualifier to filter by recent updates

### Performance Tips

- Use `per_page=100` to minimize pagination
- Filter with language, stars, and other qualifiers to narrow results
- Sort by stars or forks for most-relevant results
- Avoid high-frequency polling of search endpoints
