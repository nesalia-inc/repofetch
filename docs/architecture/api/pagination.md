# Pagination

## Overview

GitHub REST API returns paginated responses for list endpoints. Understanding pagination is essential for retrieving large datasets efficiently while managing rate limits.

## Pagination Methods

GitHub supports two pagination methods:

1. **Page-based pagination**: Using `page` and `per_page` parameters
2. **Cursor-based pagination**: Using opaque cursor values

Most endpoints use page-based pagination, but some newer endpoints use cursor-based pagination.

## Page-Based Pagination

The simplest pagination method using sequential page numbers.

### Parameters

| Parameter | Type | Default | Max | Description |
|-----------|------|---------|-----|-------------|
| `per_page` | integer | 30 | 100 | Results per page |
| `page` | integer | 1 | - | Page number |

### Example Request

```bash
curl "https://api.github.com/repos/owner/repo/contents?per_page=100&page=1" \
  -H "Authorization: Bearer <token>"
```

### Response Headers

Paginated responses include a `Link` header with navigation URLs:

```http
Link: <https://api.github.com/repos/owner/repo/contents?per_page=100&page=2>; rel="next",
      <https://api.github.com/repos/owner/repo/contents?per_page=100&page=1>; rel="first",
      <https://api.github.com/repos/owner/repo/contents?per_page=100&page=5>; rel="last"
```

Link relations:

| Relation | Description |
|----------|-------------|
| `next` | Next page of results |
| `prev` | Previous page of results |
| `first` | First page of results |
| `last` | Last page of results |

### Pagination Response Fields

Many list responses include pagination metadata:

```json
{
  "total_count": 1000,
  "incomplete_results": false,
  "items": [...]
}
```

## Cursor-Based Pagination

Some newer endpoints use cursor-based pagination for better performance and consistency.

### Parameters

| Parameter | Type | Description |
|-----------|------|-------------|
| `per_page` | integer | Results per page |
| `page` | string | Opaque cursor value (replaces page number) |

### How Cursor Pagination Works

1. First request without cursor gets initial results
2. Response includes cursor in `X-GitHub-Request-Id` or similar header
3. Subsequent requests use `page=<cursor>` to get next page
4. When no `rel="next"` in Link header, you have reached the end

### Parsing Cursor from Link Header

```javascript
function parseLinkHeader(header) {
  if (!header) return {};

  const links = {};
  header.split(',').forEach(part => {
    const [url, rel] = part.trim().split(';');
    const match = url.match(/<(.+)>/);
    const cursorMatch = url.match(/page=(\w+)/);
    if (match && cursorMatch) {
      links[rel.replace(/"/g, '').replace('rel=', '')] = {
        url: match[1],
        cursor: cursorMatch[1]
      };
    }
  });

  return links;
}

// Usage
const response = await fetch(url, options);
const linkHeader = response.headers.get('Link');
const links = parseLinkHeader(linkHeader);

if (links.next) {
  const nextCursor = links.next.cursor;
}
```

## Iterator Pattern for Pagination

Implement a reusable paginator for iterating through all results:

```javascript
async function* paginate(apiUrl, options = {}) {
  let url = apiUrl;
  const headers = {
    'Accept': 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    ...options.headers
  };

  while (url) {
    const response = await fetch(url, { ...options, headers });
    const data = await response.json();

    yield data;

    // Check for next page
    const linkHeader = response.headers.get('Link');
    const nextMatch = linkHeader?.match(/<([^>]+)>;\s*rel="next"/);

    url = nextMatch ? nextMatch[1] : null;
  }
}

// Usage
for await (const page of paginate('https://api.github.com/repos/owner/repo/contents')) {
  for (const item of page) {
    console.log(item.name);
  }
}
```

## Per-Page Limits by Endpoint

Maximum `per_page` values vary by endpoint:

| Endpoint Type | Max per_page |
|----------------|--------------|
| Search (repositories, code) | 100 |
| Repository contents | 1000 |
| Issues, Pull Requests | 100 |
| GitHub Apps installations | 100 |
| Reactions | 100 |

## Fetching All Pages

### Sequential Fetching

```javascript
async function fetchAllPages(baseUrl, token) {
  const allResults = [];
  let page = 1;
  const perPage = 100;

  while (true) {
    const response = await fetch(
      `${baseUrl}?per_page=${perPage}&page=${page}`,
      { headers: { 'Authorization': `Bearer ${token}` } }
    );

    const data = await response.json();
    allResults.push(...data);

    // Check Link header for next page
    const linkHeader = response.headers.get('Link');
    const hasNext = linkHeader?.includes('rel="next"');

    if (!hasNext || data.length < perPage) break;
    page++;
  }

  return allResults;
}
```

### Parallel Fetching with Concurrency Control

```javascript
async function fetchAllPagesParallel(baseUrl, token, concurrency = 3) {
  // First, get first page to determine total pages
  const firstResponse = await fetch(
    `${baseUrl}?per_page=100&page=1`,
    { headers: { 'Authorization': `Bearer ${token}` } }
  );

  const linkHeader = firstResponse.headers.get('Link');
  const lastMatch = linkHeader?.match(/<([^>]+)>;\s*rel="last"/);

  if (!lastMatch) {
    // Only one page
    return firstResponse.json();
  }

  // Parse total pages from last URL
  const lastPageMatch = lastMatch[1].match(/page=(\d+)/);
  const totalPages = lastPageMatch ? parseInt(lastPageMatch[1]) : 1;

  // Fetch remaining pages in parallel with concurrency control
  const pages = [firstResponse.json()];
  for (let p = 2; p <= totalPages; p += concurrency) {
    const batch = [];
    for (let i = 0; i < concurrency && p + i <= totalPages; i++) {
      batch.push(
        fetch(`${baseUrl}?per_page=100&page=${p + i}`, {
          headers: { 'Authorization': `Bearer ${token}` }
        }).then(r => r.json())
      );
    }
    pages.push(...await Promise.all(batch));
  }

  return pages.flat();
}
```

## Handling Truncated Results

Some endpoints indicate incomplete results:

```json
{
  "total_count": 5000,
  "incomplete_results": true,
  "items": [...]
}
```

When `incomplete_results` is `true`:
- The search index could not fully process the query
- Results may be missing or incomplete
- Consider narrowing the search query

## Important Pagination Limitations

1. **Maximum Results**: Most search endpoints cap at 1,000 total results
2. **Stale Results**: Paginated results are snapshots; items may change between pages
3. **Ordering Not Guaranteed**: Without explicit sort, results order may vary
4. **Rate Limit Impact**: Each page request consumes API quota

## Conditional Pagination

For large datasets, implement conditional fetching:

```javascript
async function fetchWithETag(url, token) {
  const response = await fetch(url, {
    headers: {
      'Authorization': `Bearer ${token}`,
      'If-None-Match': storedETag
    }
  });

  if (response.status === 304) {
    return cachedData; // Data unchanged
  }

  const etag = response.headers.get('ETag');
  const data = await response.json();
  return { data, etag };
}
```

## Pagination Best Practices

1. **Use Reasonable per_page**: Start with 100, reduce if memory constrained
2. **Check Link Header**: Always use Link header for navigation, not calculated pages
3. **Handle Empty Pages**: Some pages may return empty arrays
4. **Respect Rate Limits**: Add delays between requests if approaching limits
5. **Cache Results**: Repository structure rarely changes; cache aggressively
6. **Use AbortController**: Implement request cancellation for responsive applications

---

## For Repofetch

1. **Directory Contents**: Use page-based pagination with per_page=100 for most directories
2. **Large Repositories**: If directory exceeds 1,000 files, switch to Git Trees API with recursive=1
3. **Search Results**: Handle incomplete_results and limit total results to 1,000
4. **Cache Structure**: Repository file trees change rarely; cache and refresh every 5-10 minutes
5. **User Repositories**: Use paginated listing for users with many repositories
