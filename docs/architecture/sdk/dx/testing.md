# Testing with Custom Fetch

The SDK accepts a custom `fetch` implementation in its config, making it straightforward to test without hitting the real GitHub API.

## File Mock

```typescript
const mockFetch = async (url: string, options?: RequestInit) => {
  return new Response(JSON.stringify({
    name: 'test-file.ts',
    type: 'file',
    size: 1024,
    sha: 'abc123',
  }));
};
```

## Directory Mock

```typescript
const mockFetch = async (url: string, options?: RequestInit) => {
  if (url.includes('/contents')) {
    return new Response(JSON.stringify([
      {
        name: 'test-file.ts',
        type: 'file',
        size: 1024,
        sha: 'abc123',
      },
      {
        name: 'subdir',
        type: 'dir',      // Note: directories use 'dir', not 'directory'
        sha: 'def456',
      },
    ]));
  }
  return new Response(JSON.stringify({}));
};
```

**Note:** The GitHub API uses `type: 'dir'` for directories (not `'directory'`). Ensure your mocks match this format.

## Using the Mock with Client

```typescript
import { createClient } from '@nesalia/repofetch-sdk';

const client = createClient({
  fetch: mockFetch,
});

// Now client.repos.ls() uses mockFetch
const result = await client.repos.ls('owner/repo', 'src');
```

## Using Mocks with Standalone Functions

For more granular testing, use the standalone functions with a custom context:

```typescript
import { reposLs, createContext } from '@nesalia/repofetch-sdk';

const ctx = createContext({
  token: null,
  baseUrl: 'https://api.github.com',
  fetch: mockFetch,
});

const result = await reposLs(ctx, 'owner/repo', 'src');
```

## Creating Test Context

The `createContext` function creates a context object that can be passed to standalone functions:

```typescript
import { createContext } from '@nesalia/repofetch-sdk';

const ctx = createContext({
  token: 'test-token',
  baseUrl: 'https://api.github.com',
  fetch: mockFetch,
});
```

This approach allows you to:
- Test individual functions without creating a full client
- Pass different fetch implementations per test
- Easily mock specific API endpoints

## Testing Error Handling

Test error responses by configuring your mock to return error statuses:

```typescript
const errorMockFetch = async (url: string, options?: RequestInit) => {
  return new Response(JSON.stringify({ message: 'Not Found' }), {
    status: 404,
    statusText: 'Not Found',
  });
};

const errorClient = createClient({ fetch: errorMockFetch });

const result = await errorClient.repos.ls('owner/repo', 'nonexistent');
// result.ok === false
// result.error instanceof NotFoundError
```

## Testing with Result Type

The Result type makes assertions straightforward:

```typescript
const result = await client.repos.ls('owner/repo', 'src');

if (result.ok) {
  // TypeScript knows result.value exists here
  expect(result.value.items).toHaveLength(5);
  expect(result.value.items[0].type).toBe('file');
} else {
  // TypeScript knows result.error exists here
  throw new Error(`Unexpected error: ${result.error.message}`);
}
```
