# SDK Architecture Report: TypeScript SDK Layer for repofetch

## 1. Concept

### 1.1 Why a Separate SDK Makes Sense

The repofetch CLI communicates with the GitHub API to enable AI agents to explore repository code without cloning. Introducing a dedicated TypeScript SDK layer between the GitHub API and the CLI provides three fundamental architectural benefits: reusability, testability, and separation of concerns.

**Reusability.** The CLI is one consumer of GitHub API interactions. By extracting the API logic into a dedicated SDK, other consumers -- such as a Node.js-based server, a VS Code extension, a CI pipeline script, or a custom user tool -- can reuse the same typed interface without duplicating network handling, authentication, or response parsing logic. The SDK becomes the canonical way to interact with GitHub on behalf of repofetch, ensuring consistent behavior across all entry points.

**Testability.** A well-designed SDK exposes interfaces that can be mocked or stubbed at the boundary. CLI commands can depend on the SDK through abstractions (e.g., factory functions), allowing unit tests to inject mock implementations without touching the network. This turns integration tests that require real GitHub credentials into unit tests that run instantly and deterministically.

**Separation of Concerns.** The current CLI implementation couples business logic (command parsing, output formatting, alias resolution) directly to HTTP transport concerns (fetch calls, header construction, error decoding). A separate SDK enforces a clean boundary: the SDK handles transport and raw response mapping, while the CLI handles presentation, formatting, and user interaction. This keeps each layer focused and easier to evolve independently.

From a product perspective, making the SDK public also expands repofetch from a CLI-only tool into a development platform. Developers can build custom integrations, scripts, and automations on top of the same reliable, typed interface that the CLI uses internally.

---

## 2. Design Principles

### 2.1 Clean API Surface

The SDK must expose a deliberate, minimal surface area. Every public export should earn its place by serving a real consumer need. Internal implementation details -- URL construction, request retry logic, raw fetch usage, rate-limit handling -- must remain hidden behind the public interface.

The guiding rule is: consumers import behaviors (list a directory, read a file, search for code), not HTTP concepts (endpoints, headers, status codes). This means the SDK models domain concepts first and maps those to GitHub API calls internally.

### 2.2 Typed Responses

All responses must be TypeScript types or interfaces, not raw JSON or generic dictionaries. Each operation (ls, read, search, tree) returns a strongly typed result object containing exactly the fields a consumer needs, with no raw GitHub API artifacts leaking through.

For example, `client.repos.ls('owner/repo', 'src')` returns a `RepositoryContentsResult` with an `items` array where each item is typed as `FileItem | DirectoryItem`. The consumer never needs to know that GitHub's Contents API returns a `type` field whose value is `"file"` or `"dir"`.

Type safety extends to error responses. Failed operations return typed error objects (e.g., `NotFoundError`, `RateLimitError`, `AuthenticationError`) rather than throwing generic exceptions or returning ambiguous null values.
### 2.3 Consistent Error Handling

All SDK operations follow a consistent error handling pattern. Operations that can fail return a result type that is either a success value or a typed error. This allows consumers to use exhaustive pattern matching or simple if-chains to handle every failure mode explicitly.

```typescript
type Result<T, E extends Error> =
  | { ok: true; value: T }
  | { ok: false; error: E };
```

Each error type carries structured metadata: the HTTP status code, a human-readable message, and the repository or path that caused the failure. This makes debugging straightforward when something goes wrong in production.
### 2.4 Explicit Context Passing

Configuration flows through functions as parameters rather than being stored in mutable instance state. A `GitHubContext` object is passed as the first argument to every function, making all dependencies explicit and visible at the call site.

```typescript
// Every function takes context as first argument
async function reposLs(
  ctx: GitHubContext,
  repo: string,
  path?: string
): Promise<Result<RepositoryContentsResult, ReposError>>
```

This eliminates hidden dependencies that class-based `this` patterns create and ensures functions are self-contained and testable in isolation.

### 2.5 No Global State

The SDK must not mutate global state or maintain package-level singletons. Each consumer creates their own context instances. This makes the SDK safe to use in server environments with multiple tenants and trivial to test by creating a context with a mock fetch function.
---

## 3. Proposed Structure

### 3.1 Module Hierarchy

The SDK is organized into focused modules using a functional approach. Configuration is passed via context objects, and behavior lives in pure functions that accept context as the first parameter.

```
sdk/src/
  index.ts              -- Public exports (public API surface)
  context.ts            -- Context creation, configuration, and merging
  types.ts              -- Shared TypeScript interfaces and types
  errors.ts             -- Typed error classes and Result type
  modules/
    repos.ts             -- Repository operations (reposLs, reposRead, reposGetMetadata)
    search.ts            -- Code search operations (searchSearch)
    tree.ts              -- Repository tree operations (treeGetTree)
    auth.ts              -- Authentication and rate limit status (authGetStatus)
  internal/
    fetch-transport.ts  -- Low-level HTTP transport layer
    response-mapper.ts  -- Maps raw API responses to SDK types
    rate-limiter.ts     -- Token bucket rate limit handling
```

### 3.2 createClient Factory (Main Entry Point)

`createClient` is the primary consumer-facing factory function. It creates a plain object that aggregates all sub-module functions, returning a unified interface that preserves the familiar `client.repos.ls(...)` ergonomics while using functional patterns internally.

```typescript
interface GitHubClientConfig {
  token?: string;
  baseUrl?: string;
  fetch?: typeof fetch;
}

interface GitHubContext {
  token: string | null;
  baseUrl: string;
  fetch: typeof fetch;
}

function createClient(config: GitHubClientConfig = {}): GitHubClient {
  const ctx = createContext(config);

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
