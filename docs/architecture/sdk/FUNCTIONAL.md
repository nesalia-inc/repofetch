# Functional SDK Architecture

## 1. Why Functional

### 1.1 Immutability by Default

In a functional paradigm, configuration flows through functions as parameters rather than being stored in mutable instance state. This eliminates an entire category of bugs where configuration changes mid-operation cause inconsistent behavior across concurrent requests.

With the current class-based approach, `GitHubClient` stores `token`, `baseUrl`, and `fetch` in `this` properties. These are set once at construction and never modified, but the mutability is implicit -- a future developer could add a setter that breaks this invariant.

With a functional approach, the equivalent is a plain object passed as context to every function call. There is no mutable state to corrupt.

### 1.2 Easier Testing

Class-based clients require mocking the entire class interface or providing a custom `fetch` implementation. Tests often need to construct a full `GitHubClient` instance even when testing a single operation.

Functional approaches make testing significantly more granular:

- Pure functions that transform data can be tested with simple input-output assertions.
- Functions that perform I/O accept a `fetch` dependency as a parameter, not as a constructor-level configuration.
- Test fixtures can be plain objects rather than instantiated class hierarchies.
- Composition makes it trivial to swap implementations -- a real HTTP client for integration tests, a mock function for unit tests.

### 1.3 Tree-Shaking and Bundle Size

Modern bundlers perform static analysis to eliminate unused code. Class-based APIs present challenges because:

- The entire class is imported even when only one method is used.
- `this` binding inside methods prevents certain optimization patterns.
- Sub-client hierarchies (`client.repos.ls`) create object shapes that are harder for bundlers to analyze.

Functional modules that export individual functions allow bundlers to include only the code that is actually called. If a consumer only uses `reposLs`, the bundler can exclude `SearchClient`, `TreeClient`, and `AuthClient` entirely.

### 1.4 Composition and Reusability

Functional building blocks compose naturally. Small, focused functions can be combined into pipelines or higher-level abstractions without inheritance hierarchies.

For example, a rate-limited search function can be created by composing a base search function with a rate-limiter middleware:

```typescript
const rateLimitedSearch = pipe(
  searchSearch,
  withRateLimiting(rateLimiter)
);
```

This kind of composition is straightforward with functions but requires careful design patterns (decorator, strategy, proxy) with classes.

### 1.5 No Implicit State

With `this`, every method has access to the full instance state, even when it only needs a subset. This creates hidden dependencies that are not visible in the function signature.

With explicit context passing, a function's signature fully describes its dependencies. There are no hidden requirements.

```typescript
// Class-based: hidden dependency on this.config.token, this.config.baseUrl
async search(query: string, opts?: SearchOptions): Promise<Result<SearchResult, SearchError>>

// Functional: all dependencies are explicit parameters
async function searchSearch(
  ctx: GitHubContext,
  query: string,
  opts?: SearchOptions
): Promise<Result<SearchResult, SearchError>>
```

---

## 2. Design Patterns

### 2.1 Factory Functions Instead of Constructors

Instead of `new GitHubClient(config)`, use `createClient(config)` returning a plain object:

```typescript
interface GitHubContext {
  token: string | null;
  baseUrl: string;
  fetch: typeof fetch;
}

function createClient(config: GitHubClientConfig): GitHubClient {
  const ctx: GitHubContext = {
    token: config.token ?? process.env.GITHUB_TOKEN ?? null,
    baseUrl: config.baseUrl ?? 'https://api.github.com',
    fetch: config.fetch ?? globalThis.fetch,
  };

  return {
    repos: {
      ls: (repo, path) => reposLs(ctx, repo, path),
      read: (repo, ...paths) => reposRead(ctx, repo, paths),
      getMetadata: (repo) => reposGetMetadata(ctx, repo),
    },
    search: {
      search: (query, opts) => searchSearch(ctx, query, opts),
    },
    tree: {
      getTree: (repo, opts) => treeGetTree(ctx, repo, opts),
    },
    auth: {
      getStatus: () => authGetStatus(ctx),
    },
  };
}
```

This pattern retains the ergonomic fluent API (`client.repos.ls(...)`) while using plain objects internally.

### 2.2 Module Pattern for Namespacing

Group related functions into modules that are attached to the client object. Each module is a plain object with function properties, not a class instance.

```typescript
interface ReposModule {
  ls: (repo: string, path?: string) => Promise<Result<RepositoryContentsResult, ReposError>>;
  read: (repo: string, ...paths: string[]) => Promise<Result<FileContentsResult, ReposError>>;
  getMetadata: (repo: string) => Promise<Result<RepositoryMetadata, ReposError>>;
}
```

Modules are created by the factory function and closure over the shared context.

### 2.3 Pipeline Patterns for Operations

Complex operations can use pipeline patterns. For example, a file reading operation that handles truncation and fallback:

```typescript
async function readWithFallback(
  ctx: GitHubContext,
  repo: string,
  paths: string[]
): Promise<Result<FileContentsResult, ReposError>> {
  const result = await reposRead(ctx, repo, paths);

  if (result.ok && result.value.truncated) {
    // Pipeline: fall back to tree-based reading
    return pipe(
      treeGetTree(ctx, repo, {}),
      (treeResult) => filterTreeForPaths(treeResult, paths),
      (filtered) => mapTreeToFiles(ctx, repo, filtered)
    );
  }

  return result;
}
```

### 2.4 Context Passing vs Instance State

The context object (`GitHubContext`) is passed as the first argument to every function. This is explicit dependency injection.

```typescript
// Every function takes context as first argument
async function reposLs(
  ctx: GitHubContext,
  repo: string,
  path?: string
): Promise<Result<RepositoryContentsResult, ReposError>>

async function authGetStatus(
  ctx: GitHubContext
): Promise<Result<AuthStatus, AuthError>>
```

This approach has several advantages over `this`-bound methods:

- All dependencies are visible in the function signature.
- Functions are self-contained and can be called with any compatible context.
- Context can be easily extended with additional fields (e.g., a logger) without changing class hierarchies.
- Context objects can be composed: `withLogger(ctx, logger)` returns a new context with the logger added.

---

## 3. Proposed API Surface

### 3.1 Approach A: Client Object with Attached Functions

This approach retains the familiar `client.repos.ls(...)` ergonomics but uses plain objects instead of classes.

**Creation:**

```typescript
import { createClient } from '@nesalia/repofetch-sdk';

const client = createClient({
  token: process.env.GITHUB_TOKEN,
  baseUrl: 'https://github.mycompany.com/api/v3',
  fetch: customFetch,
});

// Usage: identical ergonomics to class-based version
const result = await client.repos.ls('owner/repo', 'src/lib');
```

**Client type:**

```typescript
interface GitHubClient {
  repos: ReposModule;
  search: SearchModule;
  tree: TreeModule;
  auth: AuthModule;
}
```

**Advantages:**

- Minimal migration from class-based API.
- Familiar chaining pattern `client.repos.ls(...)`.
- Context is encapsulated; consumers do not see it.

**Disadvantages:**

- The client object is still a kind of hidden state container, even if implemented as a plain object rather than a class.
- Testing still requires creating a client instance, though this is lightweight.

### 3.2 Approach B: Standalone Functions with Context Parameter

This approach exports individual functions that take context as the first parameter.

**Usage:**

```typescript
import { reposLs, createContext } from '@nesalia/repofetch-sdk';

const ctx = createContext({
  token: process.env.GITHUB_TOKEN,
  baseUrl: 'https://github.mycompany.com/api/v3',
  fetch: customFetch,
});

const result = await reposLs(ctx, 'owner/repo', 'src/lib');
```

**Advantages:**

- Every dependency is explicit at the call site.
- Functions are independently testable without a client object.
- Functions can be imported individually for tree-shaking.
- Context is just a plain object; no special wrapper needed.

**Disadvantages:**

- More verbose at call sites.
- Requires passing `ctx` to every function.
- Does not match the `client.repos.ls(...)` mental model as directly.

### 3.3 Comparison

| Aspect | Approach A (Client Object) | Approach B (Standalone Functions) |
|--------|---------------------------|----------------------------------|
| Migration from class-based | Minimal changes | Significant refactoring |
| API ergonomics | `client.repos.ls(...)` | `reposLs(ctx, repo, path)` |
| Explicit dependencies | Hidden in client object | Visible in every call |
| Tree-shaking | Good (client object groups functions) | Excellent (import only what is used) |
| Testing | Create client with mock fetch | Pass mock context directly |
| Composition | Via client object | Via function composition |
| Context extension | Via client factory | Via context object merging |

### 3.4 Recommendation: Approach A as Primary, Approach B as Alternative

For this SDK, **Approach A** (client object with attached functions) is recommended as the primary API because:

1. The SDK is designed around a fluent, hierarchical API (`client.repos.ls`). This mental model is well-established and intuitive.
2. The migration from class-based to functional is straightforward for consumers.
3. The client object is thin -- the actual logic lives in pure functions; the client is merely a convenient grouping mechanism.

Approach B (standalone functions) should also be exported for advanced use cases where consumers want maximum flexibility or are building custom compositions.

---

## 4. Module Structure

```
sdk/src/
  index.ts                    -- Public exports
  context.ts                  -- Context creation and merging
  types.ts                    -- Shared interfaces and types
  errors.ts                   -- Error classes and Result type
  modules/
    repos.ts                  -- Repository operations (reposLs, reposRead, reposGetMetadata)
    search.ts                -- Search operations (searchSearch)
    tree.ts                  -- Tree operations (treeGetTree)
    auth.ts                  -- Auth operations (authGetStatus)
  internal/
    fetch-transport.ts       -- Low-level HTTP transport
    response-mapper.ts      -- Maps raw API responses to SDK types
    rate-limiter.ts          -- Token bucket rate limit handling
```

### Module Responsibilities

**`context.ts`** -- Creates and manipulates the `GitHubContext` object. Functions for merging configs, building headers, constructing URLs.

**`modules/repos.ts`** -- Pure functions that take `GitHubContext`, repo, and path parameters. These are the actual implementation of `repos.ls`, `repos.read`, `repos.getMetadata`.

**`modules/search.ts`** -- Pure functions for `search.search`.

**`modules/tree.ts`** -- Pure functions for `tree.getTree`.

**`modules/auth.ts`** -- Pure functions for `auth.getStatus`.

**`index.ts`** -- Composes modules into the client object via `createClient`. Re-exports all public types and the `createClient` factory.

---

## 5. Code Examples: Before (Class) vs After (Functional)

### 5.1 ReposClient -- ls

**Class-based (current architecture):**

```typescript
class ReposClient {
  constructor(private readonly config: GitHubClientConfig) {}

  async ls(repo: string, path?: string): Promise<Result<RepositoryContentsResult, ReposError>> {
    const url = `${this.config.baseUrl}/repos/${repo}/contents/${path ?? ''}`;
    const response = await this.config.fetch(url, {
      headers: { Authorization: `token ${this.config.token}` },
    });

    if (!response.ok) {
      return { ok: false, error: new ReposError(/* ... */) };
    }

    const data = await response.json();
    return { ok: true, value: mapToRepositoryContentsResult(repo, path, data) };
  }
}
```

**Functional (proposed):**

```typescript
// modules/repos.ts

async function reposLs(
  ctx: GitHubContext,
  repo: string,
  path?: string
): Promise<Result<RepositoryContentsResult, ReposError>> {
  const url = buildContentsUrl(ctx, repo, path);
  const response = await ctx.fetch(url, { headers: buildHeaders(ctx) });

  if (!response.ok) {
    return { ok: false, error: new ReposError(/* ... */) };
  }

  const data = await response.json();
  return { ok: true, value: mapToRepositoryContentsResult(repo, path, data) };
}

// index.ts -- client factory

function createClient(config: GitHubClientConfig): GitHubClient {
  const ctx = createContext(config);

  return {
    repos: {
      ls: (repo, path) => reposLs(ctx, repo, path),
      read: (repo, ...paths) => reposRead(ctx, repo, paths),
      getMetadata: (repo) => reposGetMetadata(ctx, repo),
    },
    // ...
  };
}

// Usage
const client = createClient({ token: process.env.GITHUB_TOKEN });
const result = await client.repos.ls('owner/repo', 'src/lib');
```

### 5.2 ReposClient -- read

**Class-based (current architecture):**

```typescript
class ReposClient {
  async read(repo: string, ...paths: string[]): Promise<Result<FileContentsResult, ReposError>> {
    const results = await Promise.all(
      paths.map(async (path) => {
        const url = `${this.config.baseUrl}/repos/${repo}/contents/${path}`;
        const response = await this.config.fetch(url, {
          headers: { Authorization: `token ${this.config.token}` },
        });

        if (!response.ok) throw new ReposError(/* ... */);
        return mapToFileContent(repo, path, await response.json());
      })
    );

    return { ok: true, value: { repo, files: results } };
  }
}
```

**Functional (proposed):**

```typescript
async function reposRead(
  ctx: GitHubContext,
  repo: string,
  paths: string[]
): Promise<Result<FileContentsResult, ReposError>> {
  const results = await Promise.all(
    paths.map(async (path) => {
      const url = buildContentsUrl(ctx, repo, path);
      const response = await ctx.fetch(url, { headers: buildHeaders(ctx) });

      if (!response.ok) {
        throw new ReposError(/* ... */);
      }

      return mapToFileContent(repo, path, await response.json());
    })
  );

  return { ok: true, value: { repo, files: results } };
}

// Usage
const result = await client.repos.read('owner/repo', 'src/index.ts', 'src/types.ts');
```

### 5.3 SearchClient -- search

**Class-based (current architecture):**

```typescript
class SearchClient {
  constructor(private readonly config: GitHubClientConfig) {
    if (!config.token) throw new AuthenticationError('Search requires a token');
  }

  async search(query: string, opts?: SearchOptions): Promise<Result<SearchResult, SearchError>> {
    const q = opts?.repo ? `${query} repo:${opts.repo}` : query;
    const extensions = opts?.extensions?.map(e => `extension:${e}`).join(' ') ?? '';
    const searchQuery = [q, extensions].filter(Boolean).join(' ');

    const url = new URL(`${this.config.baseUrl}/search/code`);
    url.searchParams.set('q', searchQuery);
    url.searchParams.set('per_page', String(opts?.limit ?? 100));

    const response = await this.config.fetch(url.toString(), {
      headers: { Authorization: `token ${this.config.token}` },
    });

    if (!response.ok) {
      return { ok: false, error: new SearchError(/* ... */) };
    }

    const data = await response.json();
    return { ok: true, value: mapToSearchResult(query, data) };
  }
}
```

**Functional (proposed):**

```typescript
function searchSearch(
  ctx: GitHubContext,
  query: string,
  opts?: SearchOptions
): Promise<Result<SearchResult, SearchError>> {
  // Validate token at function entry
  if (!ctx.token) {
    return Promise.resolve({ ok: false, error: new AuthenticationError('Search requires a token') });
  }

  const q = opts?.repo ? `${query} repo:${opts.repo}` : query;
  const extensions = opts?.extensions?.map(e => `extension:${e}`).join(' ') ?? '';
  const searchQuery = [q, extensions].filter(Boolean).join(' ');

  const url = new URL(`${ctx.baseUrl}/search/code`);
  url.searchParams.set('q', searchQuery);
  url.searchParams.set('per_page', String(opts?.limit ?? 100));

  return ctx.fetch(url.toString(), { headers: buildHeaders(ctx) })
    .then(async (response) => {
      if (!response.ok) {
        return { ok: false, error: new SearchError(/* ... */) };
      }
      const data = await response.json();
      return { ok: true, value: mapToSearchResult(query, data) };
    });
}

// Usage
const result = await client.search.search('createContext', {
  repo: 'facebook/react',
  extensions: ['ts', 'tsx'],
  limit: 20,
});
```

### 5.4 TreeClient -- getTree

**Class-based (current architecture):**

```typescript
class TreeClient {
  constructor(private readonly config: GitHubClientConfig) {}

  async getTree(repo: string, opts?: TreeOptions): Promise<Result<TreeResult, ReposError>> {
    const branch = opts?.branch ?? 'main';
    const url = `${this.config.baseUrl}/repos/${repo}/git/trees/${branch}?recursive=1`;

    const response = await this.config.fetch(url, {
      headers: { Authorization: `token ${this.config.token}` },
    });

    if (!response.ok) {
      return { ok: false, error: new ReposError(/* ... */) };
    }

    const data = await response.json();
    const tree = buildTreeFromFlatList(data.tree, opts?.depth);

    return {
      ok: true,
      value: { repo, resolved: data.sha, tree, truncated: data.truncated },
    };
  }
}
```

**Functional (proposed):**

```typescript
async function treeGetTree(
  ctx: GitHubContext,
  repo: string,
  opts?: TreeOptions
): Promise<Result<TreeResult, ReposError>> {
  const branch = opts?.branch ?? 'main';
  const url = `${ctx.baseUrl}/repos/${repo}/git/trees/${branch}?recursive=1`;

  const response = await ctx.fetch(url, { headers: buildHeaders(ctx) });

  if (!response.ok) {
    return { ok: false, error: new ReposError(/* ... */) };
  }

  const data = await response.json();
  const tree = buildTreeFromFlatList(data.tree, opts?.depth);

  return {
    ok: true,
    value: { repo, resolved: data.sha, tree, truncated: data.truncated },
  };
}

// Usage
const result = await client.tree.getTree('owner/repo', { depth: 3, branch: 'main' });
```

### 5.5 AuthClient -- getStatus

**Class-based (current architecture):**

```typescript
class AuthClient {
  constructor(private readonly config: GitHubClientConfig) {}

  async getStatus(): Promise<Result<AuthStatus, AuthError>> {
    const url = `${this.config.baseUrl}/user`;
    const headers = this.config.token
      ? { Authorization: `token ${this.config.token}` }
      : {};

    const response = await this.config.fetch(url, { headers });

    if (!response.ok) {
      return { ok: false, error: new AuthError(/* ... */) };
    }

    const userData = await response.json();
    const rateLimitResponse = await this.config.fetch(`${this.config.baseUrl}/rate_limit`, {
      headers,
    });

    const rateLimitData = await rateLimitResponse.json();

    return {
      ok: true,
      value: {
        authenticated: !!this.config.token,
        user: userData.login,
        rateLimits: mapRateLimits(rateLimitData),
      },
    };
  }
}
```

**Functional (proposed):**

```typescript
async function authGetStatus(
  ctx: GitHubContext
): Promise<Result<AuthStatus, AuthError>> {
  const headers = buildHeaders(ctx);

  const userResponse = await ctx.fetch(`${ctx.baseUrl}/user`, { headers });

  if (!userResponse.ok) {
    return { ok: false, error: new AuthError(/* ... */) };
  }

  const userData = await userResponse.json();
  const rateLimitResponse = await ctx.fetch(`${ctx.baseUrl}/rate_limit`, { headers });

  const rateLimitData = await rateLimitResponse.json();

  return {
    ok: true,
    value: {
      authenticated: !!ctx.token,
      user: userData.login,
      rateLimits: mapRateLimits(rateLimitData),
    },
  };
}

// Usage
const result = await client.auth.getStatus();
```

---

## 6. Error Handling

### 6.1 Result Type

The `Result<T, E>` discriminated union type remains unchanged. All functions return this type.

```typescript
type Result<T, E extends Error> =
  | { ok: true; value: T }
  | { ok: false; error: E };
```

### 6.2 Error Classes

Error classes remain as they are -- they are data containers, not classes that inherit behavior. They can be plain TypeScript classes.

```typescript
class SdkError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number | null,
    public readonly repo?: string
  ) {
    super(message);
  }
}

class NotFoundError extends SdkError {
  constructor(message: string, repo?: string) {
    super(message, 404, repo);
  }
}

class RateLimitError extends SdkError {
  constructor(message: string, public readonly retryAfter?: number, repo?: string) {
    super(message, 403, repo);
  }
}

class AuthenticationError extends SdkError {
  constructor(message: string, repo?: string) {
    super(message, 401, repo);
  }
}

class AbuseRateLimitError extends SdkError {
  constructor(message: string, repo?: string) {
    super(message, 403, repo);
  }
}
```

### 6.3 Error Handling Pattern

The functional approach uses the same `Result` type, so error handling at the call site is identical to the class-based approach.

```typescript
const result = await client.repos.ls('owner/repo', 'src/lib');

if (!result.ok) {
  console.error(result.error.statusCode);
  console.error(result.error.message);
  console.error(result.error.repo);
  return;
}

console.log(result.value.items);
```

The key difference is that error creation happens inside pure functions rather than inside class methods. This makes it easier to test specific error paths without instantiating the full client.

```typescript
// Testing a specific error path is straightforward
const mockFetch = async () => new Response(null, { status: 404 });
const ctx = createContext({ fetch: mockFetch });
const result = await reposLs(ctx, 'owner/repo', 'nonexistent');

// result.ok === false
// result.error instanceof NotFoundError
```

---

## 7. Testing

### 7.1 Testing Philosophy

With functional design, testing shifts from "mock the class interface" to "provide test implementations of dependencies". The primary dependency is the `fetch` function, which is passed explicitly through the context.

### 7.2 Creating Test Contexts

```typescript
function createTestContext(overrides: Partial<GitHubClientConfig> = {}): GitHubContext {
  return {
    token: overrides.token ?? null,
    baseUrl: overrides.baseUrl ?? 'https://api.github.com',
    fetch: overrides.fetch ?? mockFetch,
  };
}
```

### 7.3 Testing Individual Functions

Functions can be tested in isolation without constructing a client.

```typescript
import { reposLs } from '../src/modules/repos';
import { createContext } from '../src/context';
import { describe, it, expect } from 'vitest';

describe('reposLs', () => {
  it('returns directory contents', async () => {
    const mockFetch = async (url: string) => {
      return new Response(JSON.stringify([
        { name: 'file.ts', type: 'file', size: 1024, sha: 'abc' },
        { name: 'subdir', type: 'dir', sha: 'def' },
      ]));
    };

    const ctx = createContext({ fetch: mockFetch });
    const result = await reposLs(ctx, 'owner/repo', 'src');

    expect(result.ok).toBe(true);
    expect(result.value.items).toHaveLength(2);
    expect(result.value.items[0].name).toBe('file.ts');
  });

  it('returns NotFoundError for 404', async () => {
    const mockFetch = async () => new Response(null, { status: 404 });
    const ctx = createContext({ fetch: mockFetch });
    const result = await reposLs(ctx, 'owner/repo', 'nonexistent');

    expect(result.ok).toBe(false);
    expect(result.error.statusCode).toBe(404);
  });
});
```

### 7.4 Testing the Client Factory

When testing the client factory, verify that modules are correctly wired.

```typescript
import { createClient } from '../src/index';
import { describe, it, expect } from 'vitest';

describe('createClient', () => {
  it('returns a client with all modules attached', () => {
    const client = createClient({ token: 'test-token' });

    expect(client.repos).toBeDefined();
    expect(client.search).toBeDefined();
    expect(client.tree).toBeDefined();
    expect(client.auth).toBeDefined();
  });

  it('passes config to underlying functions', async () => {
    let capturedToken: string | null = null;
    const mockFetch = async (url: string, options?: RequestInit) => {
      capturedToken = options?.headers?.['Authorization'] as string | null;
      return new Response('[]');
    };

    const client = createClient({ token: 'my-token', fetch: mockFetch });
    await client.repos.ls('owner/repo');

    expect(capturedToken).toBe('token my-token');
  });
});
```

### 7.5 Integration Tests

Integration tests against a real GitHub instance use the same `createClient` factory with a real token.

```typescript
describe('integration', () => {
  it('fetches real repository data', async () => {
    const client = createClient({ token: process.env.GITHUB_TOKEN });
    const result = await client.repos.ls('facebook/react', 'packages/react');

    expect(result.ok).toBe(true);
    expect(result.value.items.length).toBeGreaterThan(0);
  });
});
```

### 7.6 Testing Composition

Because functions are plain and explicit, testing composition is straightforward.

```typescript
it('readWithFallback uses tree API when contents are truncated', async () => {
  const mockFetch = async (url: string) => {
    if (url.includes('/contents')) {
      return new Response(JSON.stringify([{ name: 'file', type: 'file' }]), {
        status: 200,
        headers: { 'X-GitHub-Truncated': 'true' },
      });
    }
    return new Response(JSON.stringify({ sha: 'abc', tree: [] }));
  };

  const ctx = createContext({ fetch: mockFetch });
  const result = await readWithFallback(ctx, 'owner/repo', ['large-file']);

  expect(result.ok).toBe(true);
  // Verifies the tree fallback was called
});
```

---

## 8. Configuration

### 8.1 Context Creation

The context is created from a config object. It handles environment variable fallbacks.

```typescript
// context.ts

export interface GitHubClientConfig {
  token?: string;
  baseUrl?: string;
  fetch?: typeof fetch;
}

export interface GitHubContext {
  token: string | null;
  baseUrl: string;
  fetch: typeof fetch;
}

export function createContext(config: GitHubClientConfig = {}): GitHubContext {
  return {
    token: config.token ?? process.env.GITHUB_TOKEN ?? null,
    baseUrl: config.baseUrl ?? 'https://api.github.com',
    fetch: config.fetch ?? globalThis.fetch,
  };
}
```

### 8.2 Default Configuration

Default configuration is applied in `createContext`. No module-level singletons are created.

```typescript
export function createClient(config: GitHubClientConfig = {}): GitHubClient {
  const ctx = createContext(config);
  return buildClient(ctx);
}
```

### 8.3 Environment Variable Handling

Environment variables are resolved at context creation time. If `GITHUB_TOKEN` is set in the environment, it is used as the default token.

```typescript
// If config.token is provided, it takes precedence
// Otherwise, GITHUB_TOKEN from process.env is used
// If neither is set, token is null (unauthenticated)
```

### 8.4 Config Merging

For advanced use cases where multiple configs need to be merged (e.g., base config plus per-request config), a `mergeContext` utility is provided.

```typescript
export function mergeContext(
  base: GitHubContext,
  overrides: Partial<GitHubClientConfig>
): GitHubContext {
  return {
    token: overrides.token ?? base.token,
    baseUrl: overrides.baseUrl ?? base.baseUrl,
    fetch: overrides.fetch ?? base.fetch,
  };
}

// Usage: per-request config override
const requestCtx = mergeContext(baseCtx, { token: 'override-token' });
const result = await reposLs(requestCtx, 'owner/repo', 'path');
```

---

## 9. Migration Path

### 9.1 Breaking Change Considerations

Transitioning from a class-based API to a functional API is a **breaking change** for existing consumers. The migration requires careful planning.

### 9.2 Migration Phases

**Phase 1: Parallel Implementation**

Implement the functional API alongside the existing class-based API. Both are exported. This allows consumers to evaluate the functional approach without being forced to migrate.

**Phase 2: Deprecation Warning**

Add deprecation warnings to the class-based constructors. The warnings should indicate the class-based API will be removed in a future major version and point to the functional alternative.

```typescript
class GitHubClient {
  constructor(config: GitHubClientConfig) {
    console.warn(
      '[DEPRECATED] GitHubClient class is deprecated. ' +
      'Use createClient() factory function instead. ' +
      'See https://docs.repofetch.dev/migration/functional'
    );
    // ...
  }
}
```

**Phase 3: Major Version Bump**

In a new major version (e.g., 2.0.0), remove the class-based API entirely. The functional API is the only option.

### 9.3 Consumer Migration Steps

For each consumer migrating from class-based to functional:

1. Replace `new GitHubClient(config)` with `createClient(config)`.
2. Replace `client.repos.ls(...)` calls -- the function signatures are identical, so no parameter changes are needed.
3. Update imports: `import { GitHubClient }` becomes `import { createClient }`.
4. Verify that `this` is not used anywhere in callback functions passed to the SDK (a pattern that would not work in the functional version).

### 9.4 Type Compatibility

The functional API uses the same TypeScript types (e.g., `RepositoryContentsResult`, `SearchOptions`). Consumers do not need to update their type definitions, only the function calls.

```typescript
// Before
import { GitHubClient, type RepositoryContentsResult } from '@nesalia/repofetch-sdk';
const client = new GitHubClient({ token });
const result: RepositoryContentsResult = await client.repos.ls('owner/repo');

// After
import { createClient, type RepositoryContentsResult } from '@nesalia/repofetch-sdk';
const client = createClient({ token });
const result: RepositoryContentsResult = await client.repos.ls('owner/repo');
```

The types are identical. Only the client creation syntax changes.

### 9.5 Export Strategy During Transition

During Phase 1, the package exports both:

```typescript
// index.ts

// Functional API (new)
export { createClient, createContext, mergeContext } from './context';
export { reposLs, reposRead, reposGetMetadata } from './modules/repos';
export { searchSearch } from './modules/search';
export { treeGetTree } from './modules/tree';
export { authGetStatus } from './modules/auth';
export type { GitHubClientConfig, GitHubContext } from './context';

// Class-based API (deprecated, for migration only)
export { GitHubClient } from './github-client-deprecated';
```

---

## 10. Recommendation

### 10.1 Prefer Functional for This SDK

For this specific SDK, the functional approach is recommended over the class-based approach for the following reasons:

**The SDK is a library, not an application.** Libraries benefit disproportionately from functional design because their consumers need to integrate them with diverse codebases. Functional building blocks that compose well are easier to integrate than class hierarchies with implicit state.

**The operations are inherently stateless.** Each SDK function takes input, makes HTTP requests, and returns data. There is no shared mutable state between calls. This is the ideal scenario for functional design.

**Testability is critical for a library.** SDK consumers need to trust that the library behaves correctly. Functional design makes it trivial to test every code path with deterministic, mockable dependencies.

**Tree-shaking reduces consumer bundle impact.** Any consumer who only uses `repos.ls` should not pay the cost of `SearchClient` or `TreeClient`. Functional exports enable this.

### 10.2 Adopt Approach A with Exported Standalone Functions

The recommended implementation is:

1. **Primary API: Client object with attached functions** (`createClient`) for ergonomic, familiar usage.
2. **Secondary API: Standalone functions** (`reposLs`, `searchSearch`, etc.) exported alongside for maximum flexibility and tree-shaking.

This dual approach provides backward compatibility with the class-based mental model while enabling advanced use cases that require standalone function usage.

### 10.3 Implementation Order

1. Implement `context.ts` (types and context creation).
2. Implement `errors.ts` (Result type and error classes).
3. Implement `internal/` modules (fetch transport, response mapper, rate limiter).
4. Implement `modules/` with pure functions (`repos.ts`, `search.ts`, `tree.ts`, `auth.ts`).
5. Implement `index.ts` with `createClient` factory and all exports.
6. Add comprehensive tests for each module.
7. Update documentation to reflect functional API.

### 10.4 Do Not Use Classes

The `class` keyword should not appear anywhere in the SDK source code. The entire implementation uses:

- Plain TypeScript interfaces for types
- Plain functions for behavior
- Plain objects for grouping (modules, context, client)
- Discriminated unions for the Result type

This is a pure functional design with no object-oriented primitives.

### 10.5 Summary

The functional architecture described in this document provides the same capabilities as the class-based design while offering superior testability, tree-shaking, composition, and explicit dependency management. The SDK becomes a set of composable building blocks that consumers can use in the way that best fits their codebase, rather than forcing them into an object-oriented paradigm that may not match their architectural preferences.
