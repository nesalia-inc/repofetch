# repofetch DX Guide

**Complete Developer Experience reference for repofetch CLI and SDK**

---

## Table of Contents

1. [CLI Overview](#1-cli-overview)
2. [SDK Overview](#2-sdk-overview)
3. [CLI Commands](#3-cli-commands)
4. [SDK Functions](#4-sdk-functions)
5. [Workflows](#5-workflows)
6. [Error Handling](#6-error-handling)
7. [Configuration](#7-configuration)
8. [AI Agent Integration](#8-ai-agent-integration)
9. [Performance Tips](#9-performance-tips)

---

## 1. CLI Overview

### What is repofetch?

repofetch bridges the gap between GitHub source code and AI context. It provides surgical code extraction via the GitHub API without requiring a full local clone.

### Installation

```bash
npm install -g repofetch
# or
pnpm add -g repofetch
```

### Setup

```bash
# Authenticate with GitHub (required for search, recommended for higher rate limits)
repofetch auth login
```

### Output Format

All CLI output is JSON by default, optimized for LLM consumption:
- Abbreviated keys (n=name, t=type, s=size, s=source)
- Minified structure
- XML-like tags for file content

---

## 2. SDK Overview

### What is @nesalia/repofetch-sdk?

A TypeScript SDK providing programmatic access to GitHub repository data. Uses a functional approach with no classes.

### Installation

```bash
npm install @nesalia/repofetch-sdk
```

### Functional Design

The SDK uses:
- Factory functions instead of constructors
- Plain objects with functions (no class instances)
- Explicit context passing
- Result type for error handling

### Quick Start

```typescript
import { createClient } from '@nesalia/repofetch-sdk';

const client = createClient({ token: process.env.GITHUB_TOKEN });

const result = await client.repos.ls('facebook/react', 'packages/react/src');
if (result.ok) {
  console.log(result.value.items);
}
```

---

## 3. CLI Commands

### auth

Check authentication status and rate limits.

```bash
repofetch auth status
```

**Output:**
```json
{
  "authenticated": true,
  "user": "octocat",
  "rateLimits": {
    "core": { "remaining": 4998, "limit": 5000, "reset": 1699999999 },
    "search": { "remaining": 29, "limit": 30 }
  }
}
```

---

### ls

List directory contents of a repository.

```bash
repofetch ls <owner/repo> [path]
```

**Options:**
| Flag | Description |
|------|-------------|
| `-d, --depth <n>` | Recursion depth (default: 1) |

**Example:**
```bash
repofetch ls facebook/react packages/react/src
```

**Output:**
```json
{
  "repo": "facebook/react",
  "path": "packages/react/src",
  "items": [
    { "n": "React.js", "t": "f", "s": 1240 },
    { "n": "ReactFiber.js", "t": "f", "s": 8540 },
    { "n": "hooks", "t": "d" }
  ]
}
```

---

### read

Fetch raw content of one or more files.

```bash
repofetch read <owner/repo> <path1> [path2] [path3...]
```

**Options:**
| Flag | Description |
|------|-------------|
| `--line <range>` | Fetch specific lines (e.g., "10-50") |

**Example:**
```bash
repofetch read facebook/react packages/react/src/ReactFiber.js
```

**Output:**
```json
{
  "repo": "facebook/react",
  "files": [
    {
      "path": "packages/react/src/ReactFiber.js",
      "content": "// Full file content...",
      "sha": "abc123",
      "sourceUrl": "https://github.com/facebook/react/blob/main/..."
    }
  ]
}
```

---

### search

Search for code across a repository using GitHub's Code Search API.

```bash
repofetch search "<query>" -r <owner/repo> [options]
```

**Options:**
| Flag | Description |
|------|-------------|
| `-r, --repo <owner/repo>` | Target repository |
| `-e, --ext <ext>` | Filter by file extension |
| `--path <path>` | Search within a specific path |
| `--limit <n>` | Limit results (max 1000) |
| `--json` | Output as JSON |

**Example:**
```bash
repofetch search "createContext" -r facebook/react --ext ts,tsx
```

**Output:**
```json
{
  "query": "createContext",
  "repo": "facebook/react",
  "totalMatches": 12,
  "incomplete": false,
  "matches": [
    {
      "path": "packages/react/src/ReactContext.js",
      "line": 15,
      "fragment": "export const AppContext = createContext<Config | null>(null);",
      "sourceUrl": "https://github.com/facebook/react/blob/main/..."
    }
  ]
}
```

**Note:** Requires authentication. Unauthenticated requests return an error.

---

### tree

Get a recursive tree view of repository structure.

```bash
repofetch tree <owner/repo> [options]
```

**Options:**
| Flag | Description |
|------|-------------|
| `--depth <n>` | Maximum depth (default: 3) |
| `--branch <name>` | Target branch (default: main) |

**Example:**
```bash
repofetch tree facebook/react --depth 2
```

**Output:**
```json
{
  "repo": "facebook/react",
  "resolved": "facebook/react",
  "truncated": false,
  "tree": {
    "packages": {
      "react": {
        "src": {
          "React.js": "file",
          "hooks": "directory"
        }
      }
    },
    "package.json": "file"
  }
}
```

---

### alias

Manage short names for frequently used repositories.

```bash
# Set an alias
repofetch alias set <name> <owner/repo>

# List all aliases
repofetch alias list

# Remove an alias
repofetch alias rm <name>
```

**Example:**
```bash
repofetch alias set react facebook/react
repofetch alias set next vercel/next.js

# Use alias
repofetch ls react packages/react-reconciler
repofetch tree next --depth 2
```

**Config location:** `~/.config/repofetch/aliases.json`

---

### explain

Deep analysis using a sub-agent that iteratively searches, reads, and synthesizes findings.

```bash
repofetch explain <owner/repo> "<question>"
```

**Example:**
```bash
repofetch explain facebook/react "How does the use() hook work internally?"
```

**Output:**
```json
{
  "subject": "facebook/react",
  "query": "How does the use() hook work internally?",
  "summary": "The use() hook handles Promises and Contexts by throwing...",
  "keyFiles": [
    "packages/react-reconciler/src/ReactFiberHooks.js",
    "packages/shared/ReactSharedInternals.js"
  ],
  "technicalDetails": {
    "mechanism": "Suspense-based unwrapping",
    "supportedTypes": ["Promise", "Context"]
  }
}
```

---

## 4. SDK Functions

### createClient

Factory function that creates a configured client.

```typescript
import { createClient } from '@nesalia/repofetch-sdk';

const client = createClient({
  token: 'ghp_xxx',           // Optional, falls back to GITHUB_TOKEN env
  baseUrl: 'https://api.github.com',  // For GitHub Enterprise
  fetch: customFetch          // Optional, for testing
});
```

### repos

#### reposLs - List directory contents

```typescript
const result = await client.repos.ls('owner/repo', 'src/lib');
// or standalone
import { reposLs } from '@nesalia/repofetch-sdk';
const result = await reposLs(ctx, 'owner/repo', 'src/lib');
```

**Response:**
```typescript
{
  ok: true,
  value: {
    repo: string,
    path: string,
    truncated: boolean,
    items: Array<{
      name: string,
      type: 'file' | 'dir',
      size?: number,
      sha?: string,
      sourceUrl: string
    }>
  }
}
```

#### reposRead - Read file contents

```typescript
const result = await client.repos.read('owner/repo', 'src/index.ts', 'src/types.ts');
```

**Response:**
```typescript
{
  ok: true,
  value: {
    repo: string,
    files: Array<{
      path: string,
      content: string,
      sha: string,
      sourceUrl: string
    }>
  }
}
```

#### reposGetMetadata - Get repository metadata

```typescript
const result = await client.repos.getMetadata('facebook/react');
```

**Response:**
```typescript
{
  ok: true,
  value: {
    name: string,
    owner: string,
    description: string | null,
    defaultBranch: string,
    stargazerCount: number,
    language: string | null,
    sourceUrl: string
  }
}
```

---

### search

#### searchCode - Search for code

```typescript
const result = await client.search.search('createContext', {
  repo: 'facebook/react',
  extensions: ['ts', 'tsx'],
  limit: 20
});
```

**Note:** Requires authentication. Returns `AuthenticationError` without a token.

**Response:**
```typescript
{
  ok: true,
  value: {
    query: string,
    totalMatches: number,
    incomplete: boolean,
    matches: Array<{
      path: string,
      line: number,
      fragment: string,
      sourceUrl: string
    }>
  }
}
```

---

### tree

#### treeGetTree - Get repository tree

```typescript
const result = await client.tree.getTree('owner/repo', {
  depth: 3,
  branch: 'main'
});
```

**Response:**
```typescript
{
  ok: true,
  value: {
    repo: string,
    resolved: string,
    truncated: boolean,
    tree: {
      [name: string]: 'file' | TreeNode
    }
  }
}
```

---

### auth

#### authGetStatus - Check auth status

```typescript
const result = await client.auth.getStatus();
```

**Response:**
```typescript
{
  ok: true,
  value: {
    authenticated: boolean,
    user: string | null,
    rateLimits: {
      core: { remaining: number, limit: number, reset: number },
      search: { remaining: number, limit: number, reset: number },
      codeSearch: { remaining: number, limit: number, reset: number }
    }
  }
}
```

---

## 5. Workflows

### AI Agent Loop

```
1. Explore structure
   repofetch ls owner/repo src

2. Find relevant code
   repofetch search "functionName" -r owner/repo --ext ts

3. Read the files
   repofetch read owner/repo src/path/to/file1.ts src/path/to/file2.ts

4. Analyze and respond
```

### Multi-Repository Analysis

```bash
# Set aliases for frequently used repos
repofetch alias set react facebook/react
repofetch alias set next vercel/next.js

# Compare implementations
repofetch ls react packages/react-reconciler
repofetch ls next packages/next/server

# Read specific files from each
repofetch read react packages/react-reconciler/src/ReactFiberHooks.js
repofetch read next packages/next/server/api-utils.js
```

### SDK Workflow

```typescript
import { createClient } from '@nesalia/repofetch-sdk';

const client = createClient({ token: process.env.GITHUB_TOKEN });

async function analyzeRepo(owner: string, repo: string, topic: string) {
  // Search for relevant code
  const searchResult = await client.search.search(topic, { repo: `${owner}/${repo}` });
  if (!searchResult.ok) return;

  // Read matching files
  const paths = searchResult.value.matches.map(m => m.path);
  const readResult = await client.repos.read(`${owner}/${repo}`, ...paths);
  if (!readResult.ok) return;

  // Analyze content
  return readResult.value.files.map(f => f.content).join('\n');
}
```

---

## 6. Error Handling

### CLI Errors

All CLI errors return structured JSON:

```json
{
  "error": "NOT_FOUND",
  "message": "Repository not found",
  "status": 404,
  "path": "nonexistent/file.ts"
}
```

### Error Codes

| Code | HTTP Status | Description |
|------|-------------|-------------|
| `NOT_FOUND` | 404 | Repository, path, or file not found |
| `AUTHENTICATION_ERROR` | 401 | Invalid or missing token |
| `RATE_LIMIT_ERROR` | 403 | Rate limit exceeded, retry after reset |
| `ABUSE_RATE_LIMIT_ERROR` | 403 | Secondary limit, use exponential backoff |
| `PERMISSION_ERROR` | 403 | Token lacks required permissions |
| `VALIDATION_ERROR` | 422 | Invalid parameters |
| `SERVER_ERROR` | 500/503 | GitHub server error |

### SDK Errors

All SDK functions return `Result<T, E>`:

```typescript
const result = await client.repos.read('owner/repo', 'file.txt');

if (!result.ok) {
  console.log(result.error.statusCode);  // e.g., 404
  console.log(result.error.message);     // Human-readable
  console.log(result.error.repo);        // The repo that failed

  // Handle specific error types
  if (result.error instanceof NotFoundError) {
    // Handle 404
  } else if (result.error instanceof RateLimitError) {
    // Handle rate limit
  }
}
```

### Error Classes

| Class | Use When |
|-------|----------|
| `SdkError` | Base error class |
| `NotFoundError` | 404 - resource not found |
| `AuthenticationError` | 401 - auth required or failed |
| `RateLimitError` | 403 - standard rate limit (check `retryAfter`) |
| `AbuseRateLimitError` | 403 - secondary limit (use exponential backoff) |
| `PermissionError` | 403 - `resource_not_accessible_by_token` |
| `ValidationError` | 422 - invalid input |
| `SearchError` | Search-specific errors |
| `ReposError` | Repository operation errors |

### Rate Limit Handling

```typescript
// Standard rate limit - use retry-after header
if (result.error instanceof RateLimitError) {
  const retryAfter = result.error.retryAfter;  // seconds
}

// Abuse rate limit - exponential backoff
if (result.error instanceof AbuseRateLimitError) {
  // Implement exponential backoff: 1s, 2s, 4s, 8s...
}
```

---

## 7. Configuration

### CLI Config Files

| OS | Location |
|----|----------|
| Linux | `~/.config/repofetch/` |
| macOS | `~/.config/repofetch/` |
| Windows | `%APPDATA%/repofetch/` |

**aliases.json:**
```json
{
  "react": "facebook/react",
  "next": "vercel/next.js"
}
```

### Environment Variables

| Variable | Description |
|----------|-------------|
| `GITHUB_TOKEN` | GitHub Personal Access Token |
| `REPOFETCH_BASE_URL` | Custom GitHub Enterprise URL |

### SDK Configuration

```typescript
interface ClientConfig {
  token?: string;              // Falls back to GITHUB_TOKEN
  baseUrl?: string;           // Default: https://api.github.com
  fetch?: typeof fetch;       // Custom fetch for testing
}

interface CreateContextOptions extends ClientConfig {
  // All config options
}
```

---

## 8. AI Agent Integration

### Claude Tool Definition

```json
{
  "name": "repofetch",
  "description": "Fetch code from GitHub repositories without cloning",
  "input_schema": {
    "type": "object",
    "properties": {
      "command": {
        "type": "string",
        "enum": ["ls", "read", "search", "tree", "alias", "auth"]
      },
      "repo": { "type": "string" },
      "path": { "type": "string" },
      "query": { "type": "string" }
    }
  }
}
```

### Usage Instructions for AI

```
You have access to repofetch CLI. To explore an unfamiliar library:

  - repofetch ls <repo> [path]           List directory contents
  - repofetch search "<query>" -r <repo>  Find code in repository
  - repofetch read <repo> <paths...>      Read full file contents
  - repofetch tree <repo> --depth N       View repository structure

Use these tools to gather context before answering questions about
specific implementations.
```

### MCP Server Mode

```json
{
  "mcpServers": {
    "repofetch": {
      "command": "repofetch",
      "args": ["mcp-start"]
    }
  }
}
```

---

## 9. Performance Tips

### Minimize API Calls

1. **Batch reads:** Fetch multiple files in one call
   ```bash
   repofetch read owner/repo file1.ts file2.ts file3.ts
   ```

2. **Use search before read:** Find relevant files first
   ```bash
   repofetch search "useCallback" -r owner/repo --ext ts
   repofetch read owner/repo packages/x/src/useCallback.ts
   ```

3. **Limit tree depth:** Only explore what you need
   ```bash
   repofetch tree owner/repo --depth 2  # vs default 3
   ```

### Rate Limit Optimization

| Strategy | Benefit |
|----------|---------|
| Authenticate | 5,000 req/hr vs 60 req/hr |
| Use aliases | Avoid repeated owner/repo parsing |
| Batch operations | Fewer connection setups |
| Check rate limits | `repofetch auth status` before heavy usage |

### Caching

The CLI does not cache by default. For repeated queries:
- Use aliases for frequently accessed repos
- Implement local caching in your application using SDK

---

## Quick Reference

### CLI Commands

| Command | Description |
|---------|-------------|
| `repofetch auth login` | Authenticate with GitHub |
| `repofetch auth status` | Check auth and rate limits |
| `repofetch ls <repo> [path]` | List directory contents |
| `repofetch read <repo> <paths...>` | Read file contents |
| `repofetch search "<query>" -r <repo>` | Search code |
| `repofetch tree <repo> [--depth N]` | View repository tree |
| `repofetch alias set <name> <repo>` | Create repository alias |
| `repofetch explain <repo> "<question>"` | Deep analysis |

### SDK Functions

| Module | Functions |
|--------|-----------|
| `repos` | `ls`, `read`, `getMetadata` |
| `search` | `search` |
| `tree` | `getTree` |
| `auth` | `getStatus` |

### File Size Limits

| Size | API Behavior |
|------|--------------|
| < 1 MB | Direct download via Contents API |
| 1 MB - 100 MB | Use Blobs API |
| > 100 MB | Not supported |

### Directory Limits

| Limit | Description |
|-------|-------------|
| 1,000 files | Contents API truncates directory listings |
| 100,000 entries | Trees API entry limit |
| 7 MB | Trees API response size limit |

Use Trees API (`tree.getTree()`) for large directories.

---

## Documentation Links

- [CLI DX](architecture/cli/DX.md)
- [SDK DX](architecture/sdk/dx/)
- [GitHub API](architecture/api/)
