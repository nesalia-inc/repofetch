# Developer Experience (DX) Documentation for repofetch CLI

## Table of Contents

1. [Philosophy](#1-philosophy)
2. [Quick Start](#2-quick-start)
3. [Core Commands](#3-core-commands)
4. [Workflows](#4-workflows)
5. [Output Formats](#5-output-formats)
6. [Configuration](#6-configuration)
7. [Error Handling](#7-error-handling)
8. [Performance Tips](#8-performance-tips)
9. [Integration Examples](#9-integration-examples)
10. [Comparison](#10-comparison)

---

## 1. Philosophy

### AI-Native CLI Design

repofetch is designed from the ground up for AI agents, not human readability. Every design decision prioritizes machine parsing efficiency, minimal context overhead, and surgical precision in code retrieval.

### Core Design Principles

**JSON-First Output**
All command outputs are structured JSON with abbreviated keys to minimize token consumption. While the output remains parseable by humans, it is optimized for LLM context injection. Key abbreviations include:
- `n` for name
- `t` for type (file `f` or directory `d`)
- `s` for size in bytes
- `sha` for Git object identifier

**No Local Clone Philosophy**
repofetch uses GitHub APIs directly, never executing `git clone`. This provides three key advantages:
- Zero local storage footprint
- Always-fresh data from the repository's default branch
- Surgical access without downloading entire repositories

**Token Awareness**
repofetch can append token counts to outputs (`<!-- Tokens: N -->`), enabling AI agents to track context consumption and make informed decisions about what to retrieve.

**Sub-Agent Capability**
The `explain` command launches an autonomous research loop that iteratively explores repositories, searches code, and reads files to produce structured analysis without requiring human guidance.

### Why JSON Output?

Traditional CLI tools output human-readable text with formatting, colors, and decorative elements. While visually appealing, this wastes tokens when the output is fed to an AI. repofetch's JSON output:

- Is directly parseable without text extraction
- Contains only semantically meaningful data
- Uses abbreviated keys to reduce character count
- Can be streamed or processed incrementally
- Supports partial parsing if context limits are approached

### Token Optimization Strategy

Tokens are the primary cost in AI interactions. repofetch addresses this through:

1. **Abbreviated Keys**: `n`, `t`, `s` instead of `name`, `type`, `size`
2. **Depth Limiting**: The `tree` command defaults to reasonable depth limits
3. **Fragment Search**: `search` returns code fragments, not entire files
4. **Selective Retrieval**: `read` fetches only specified files, not directories
5. **Alias Reduction**: Short aliases reduce command string length

---

## 2. Quick Start

### Installation

**Via npm (Global)**

```bash
npm install -g repofetch
```

**Via pnpm (Recommended for Monorepos)**

```bash
pnpm add -g repofetch
```

**Via yarn**

```bash
yarn global add repofetch
```

**Verify Installation**

```bash
repofetch --version
```

### Authentication Setup

GitHub API access requires authentication for:
- Search API (required, as GitHub mandates authentication)
- Higher rate limits on all APIs (authenticated: 5000 requests/hour vs unauthenticated: 60 requests/hour)

**Login Command**

```bash
repofetch auth login
```

This command will:
1. Prompt for a GitHub Personal Access Token (PAT)
2. Validate the token against the GitHub API
3. Store the token securely in the configuration directory

**Token Requirements**

The Personal Access Token requires these scopes:
- `repo` (full repository access) - required for private repository access
- `read:user` - for rate limit information display

For public repository access only, a token with no specific scopes is sufficient.

**Verify Authentication**

```bash
repofetch auth --status
```

Expected output:

```json
{
  "authenticated": true,
  "user": "octocat",
  "rate_limit_remaining": 4998
}
```

### First Commands

**List a Repository's Root Directory**

```bash
repofetch ls facebook/react
```

**Search for Code in a Repository**

```bash
repofetch search "createContext" -r facebook/react
```

**Read a Specific File**

```bash
repofetch read facebook/react packages/react/src/index.js
```

**Get Repository Architecture**

```bash
repofetch tree facebook/react --depth 2
```

**Set an Alias for Quick Access**

```bash
repofetch alias set react facebook/react
repofetch tree react --depth 2
```

---

## 3. Core Commands

### 3.1 `ls` - Directory Listing

Lists files and directories at the specified path within a repository without downloading content.

**Syntax**

```
repofetch ls <owner/repo> [path]
```

**Arguments**

| Argument | Required | Description |
|----------|----------|-------------|
| `owner/repo` | Yes | Repository identifier (e.g., `facebook/react`) |
| `path` | No | Directory path within the repository (defaults to root) |

**Options**

| Flag | Description |
|------|-------------|
| `-c, --copy` | Copy output to clipboard |
| `-o, --output <file>` | Save output to file |

**Example**

```bash
repofetch ls facebook/react packages/react-reconciler/src
```

**JSON Output Structure**

```json
{
  "repo": "facebook/react",
  "path": "packages/react-reconciler/src",
  "items": [
    {
      "n": "ReactFiberHooks.js",
      "t": "f",
      "s": 45230
    },
    {
      "n": "ReactFiber.js",
      "t": "f",
      "s": 38120
    },
    {
      "n": "ReactWorkTags.js",
      "t": "f",
      "s": 2140
    },
    {
      "n": "ReactTypes.js",
      "t": "f",
      "s": 12450
    }
  ]
}
```

**Field Definitions**

| Field | Type | Description |
|-------|------|-------------|
| `repo` | string | Repository identifier |
| `path` | string | Requested directory path |
| `items` | array | List of files and directories |
| `items[].n` | string | Item name |
| `items[].t` | string | Item type: `f` (file) or `d` (directory) |
| `items[].s` | number | File size in bytes (files only) |

---

### 3.2 `search` - Global Code Search

Searches code across the entire repository using GitHub's Code Search API. Returns matching code fragments with surrounding context.

**Syntax**

```
repofetch search "<query>" -r <owner/repo> [--ext <extensions>]
```

**Arguments**

| Argument | Required | Description |
|----------|----------|-------------|
| `query` | Yes | Search query string (use quotes for phrases) |
| `-r, --repo` | Yes | Repository identifier |

**Options**

| Flag | Description |
|------|-------------|
| `--ext <ext1,ext2>` | Filter by file extensions (e.g., `ts,tsx,js`) |
| `-c, --copy` | Copy output to clipboard |
| `-o, --output <file>` | Save output to file |

**Example**

```bash
repofetch search "createContext" -r facebook/react --ext ts,tsx
```

**JSON Output Structure**

```json
{
  "query": "createContext",
  "total_matches": 12,
  "matches": [
    {
      "path": "packages/react/src/ReactContext.js",
      "line": 15,
      "fragment": "export const AppContext = createContext<Config | null>(null);"
    },
    {
      "path": "packages/react/src/main.tsx",
      "line": 4,
      "fragment": "import { createContext } from 'react';"
    },
    {
      "path": "packages/react-reconciler/src/ReactFiberHooks.js",
      "line": 1204,
      "fragment": "function createContext<T>(defaultValue: T): Context<T> {"
    }
  ]
}
```

**Field Definitions**

| Field | Type | Description |
|-------|------|-------------|
| `query` | string | The search query |
| `total_matches` | number | Total number of matches (GitHub caps at 1000) |
| `matches` | array | Array of match objects |
| `matches[].path` | string | File path containing the match |
| `matches[].line` | number | Line number of the match |
| `matches[].fragment` | string | Code snippet containing the match |

**Important Notes**

- Authentication is mandatory for search operations
- GitHub search has a maximum of 1000 results
- Search is performed on the default branch only
- File size limits apply (files over 384 KB are skipped)

---

### 3.3 `read` - Multi-File Retrieval

Fetches full raw content of one or more files in a single command, reducing round-trips to the API.

**Syntax**

```
repofetch read <owner/repo> <path1> [path2] [path3...]
```

**Arguments**

| Argument | Required | Description |
|----------|----------|-------------|
| `owner/repo` | Yes | Repository identifier |
| `pathN` | Yes | One or more file paths within the repository |

**Options**

| Flag | Description |
|------|-------------|
| `--line <range>` | Fetch specific line range (e.g., `10-50`) |
| `-c, --copy` | Copy output to clipboard |
| `-o, --output <file>` | Save output to file |

**Example**

```bash
repofetch read facebook/react packages/react/index.js packages/react/package.json
```

**JSON Output Structure**

```json
{
  "repo": "facebook/react",
  "files": [
    {
      "path": "packages/react/index.js",
      "content": "export const version = '19.0.0';\nexport { createContext } from './src/ReactContext';\nexport { useState } from './src/ReactHooks';\n...",
      "sha": "a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6",
      "source_url": "https://github.com/facebook/react/blob/main/packages/react/index.js"
    },
    {
      "path": "packages/react/package.json",
      "content": "{\n  \"name\": \"react\",\n  \"version\": \"19.0.0\",\n  ...\n}",
      "sha": "e5f6g7h8i9j0k1l2m3n4o5p6q7r8s9t0",
      "source_url": "https://github.com/facebook/react/blob/main/packages/react/package.json"
    }
  ]
}
```

**Field Definitions**

| Field | Type | Description |
|-------|------|-------------|
| `repo` | string | Repository identifier |
| `files` | array | Array of file objects |
| `files[].path` | string | File path |
| `files[].content` | string | Raw file content (decoded) |
| `files[].sha` | string | Git blob SHA for cache validation |
| `files[].source_url` | string | Direct URL to file on GitHub |

**Line Range Syntax**

```bash
# Read lines 100-200 of a file
repofetch read owner/repo path/to/file.js --line 100-200
```

---

### 3.4 `tree` - Directory Structure

Provides a recursive bird's-eye view of the project architecture. Uses depth limiting to control token consumption.

**Syntax**

```
repofetch tree <owner/repo> [--depth <number>]
```

**Arguments**

| Argument | Required | Description |
|----------|----------|-------------|
| `owner/repo` | Yes | Repository identifier |

**Options**

| Flag | Default | Description |
|------|---------|-------------|
| `--depth <n>` | 3 | Maximum directory depth to traverse |
| `-c, --copy` | - | Copy output to clipboard |
| `-o, --output <file>` | - | Save output to file |

**Example**

```bash
repofetch tree facebook/react --depth 2
```

**JSON Output Structure**

```json
{
  "repo": "facebook/react",
  "resolved": "facebook/react",
  "tree": {
    "packages": {
      "react": {
        "src": {
          "ReactContext.js": "file",
          "ReactHooks.js": "file",
          "ReactFiberHooks.js": "file",
          "index.js": "file"
        },
        "package.json": "file"
      },
      "react-dom": {
        "src": {
          "client": ["ReactDOMRoot.js", "ReactDOMComponentTree.js"],
          "server": ["ReactDOMServer.js", "ReactDOMServerRendering.js"],
          "index.js": "file"
        },
        "package.json": "file"
      }
    },
    "package.json": "file",
    "README.md": "file"
  }
}
```

**Field Definitions**

| Field | Type | Description |
|-------|------|-------------|
| `repo` | string | Original repository identifier |
| `resolved` | string | Resolved repository (follows redirects) |
| `tree` | object | Recursive tree structure |

---

### 3.5 `alias` - Alias Management

Creates, lists, and removes short names for frequently analyzed repositories. Aliases reduce token usage in command strings and simplify interaction.

**Syntax**

```
repofetch alias set <name> <owner/repo>
repofetch alias list
repofetch alias rm <name>
```

**Subcommands**

| Subcommand | Description |
|------------|-------------|
| `set <name> <owner/repo>` | Create or update an alias |
| `list` | Display all configured aliases |
| `rm <name>` | Remove an alias |

**Examples**

```bash
# Create aliases
repofetch alias set react facebook/react
repofetch alias set next vercel/next.js
repofetch alias set lodash lodash/lodash

# List all aliases
repofetch alias list

# Remove an alias
repofetch alias rm react
```

**List Output Structure**

```json
{
  "aliases": {
    "react": "facebook/react",
    "next": "vercel/next.js",
    "lodash": "lodash/lodash"
  }
}
```

**Using Aliases**

Once set, use aliases anywhere a repository identifier is expected:

```bash
repofetch tree react --depth 2
repofetch ls react/packages/react-reconciler
repofetch read react packages/react/index.js
repofetch search "useCallback" -r react --ext ts,tsx
```

---

### 3.6 `explain` - Deep Analysis (Sub-Agent Mode)

Launches an autonomous research loop that iteratively explores, searches, and reads code to produce structured analysis. This command does not require human guidance after the initial query.

**Syntax**

```
repofetch explain <repo> "<question>"
```

**Arguments**

| Argument | Required | Description |
|----------|----------|-------------|
| `repo` | Yes | Repository identifier or alias |
| `question` | Yes | Research question in natural language |

**Example**

```bash
repofetch explain react "How does the use() hook work internally?"
```

**JSON Output Structure**

```json
{
  "subject": "react",
  "query": "How does the use() hook work internally?",
  "summary": "The use() hook handles Promises and Contexts by throwing a 'suspense' trigger if the value is not ready, allowing React's suspense boundary to catch and display a fallback until the async operation completes.",
  "key_files": [
    "packages/react-reconciler/src/ReactFiberHooks.js",
    "packages/shared/ReactSharedInternals.js",
    "packages/react/src/React.js"
  ],
  "technical_details": {
    "mechanism": "Suspense-based unwrapping via thrown special values",
    "supported_types": ["Promise", "Context"],
    "error_handling": "Distinguishes between Promise suspension and actual errors",
    "version_added": "19.0.0 (experimental in 18.x)"
  },
  "sources": [
    {
      "path": "packages/react-reconciler/src/ReactFiberHooks.js",
      "lines": "1200-1250",
      "description": "Main use() implementation"
    },
    {
      "path": "packages/shared/ReactSharedInternals.js",
      "lines": "1-50",
      "description": "Shared internal types and constants"
    }
  ]
}
```

**Field Definitions**

| Field | Type | Description |
|-------|------|-------------|
| `subject` | string | Repository alias or identifier |
| `query` | string | Original research question |
| `summary` | string | High-level explanation |
| `key_files` | string[] | Most relevant files for the topic |
| `technical_details` | object | Detailed technical information |
| `sources` | array | File references with line ranges |

**Use Cases**

- Understanding architectural decisions
- Investigating implementation details
- Researching how specific features work
- Finding related code across multiple files
- Answering "how does X work" questions

---

### 3.7 `auth` - Authentication Management

Verifies GitHub access level, displays rate limit information, and manages authentication state.

**Syntax**

```
repofetch auth login
repofetch auth --status
repofetch auth logout
```

**Subcommands and Options**

| Command/Flag | Description |
|--------------|-------------|
| `login` | Initiate interactive authentication flow |
| `--status` | Display current authentication and rate limit state |
| `logout` | Clear stored credentials |

**Status Output Structure**

```json
{
  "authenticated": true,
  "user": "octocat",
  "token_scope": "repo",
  "rate_limit_remaining": 4998,
  "rate_limit_total": 5000,
  "rate_limit_resets_at": "2024-01-15T15:00:00Z"
}
```

**Field Definitions**

| Field | Type | Description |
|-------|------|-------------|
| `authenticated` | boolean | Whether a valid token is stored |
| `user` | string | GitHub username associated with token |
| `token_scope` | string | Scope level of the token |
| `rate_limit_remaining` | number | Remaining API requests in current window |
| `rate_limit_total` | number | Total API requests allowed per hour |
| `rate_limit_resets_at` | string | ISO 8601 timestamp when rate limit resets |

---

### 3.8 `mcp-start` - MCP Server Mode

Starts a JSON-RPC server implementing the Model Context Protocol, allowing AI agents to directly own repofetch tools as native capabilities.

**Syntax**

```
repofetch mcp-start
```

**Purpose**

When running in MCP mode, repofetch provides a standardized interface for AI agents to call its functionality without shell execution overhead. The agent registers the MCP server in its configuration and then has access to repofetch capabilities as native tools.

**MCP Server Configuration Example**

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

**Available MCP Tools**

When connected via MCP, AI agents have access to:

| Tool | Description |
|------|-------------|
| `repofetch_ls` | List directory contents |
| `repofetch_search` | Search code in repository |
| `repofetch_read` | Read file contents |
| `repofetch_tree` | Get repository tree structure |
| `repofetch_alias_list` | List configured aliases |
| `repofetch_auth_status` | Check authentication state |

---

## 4. Workflows

### 4.1 AI Agent Loop: Explore -> Search -> Read -> Analyze

This is the primary workflow for using repofetch in an AI agent context.

**Phase 1: Explore (ls, tree)**

Begin by understanding the repository structure. Start broad and narrow down.

```bash
# Get high-level architecture
repofetch tree <repo> --depth 2

# Explore specific areas of interest
repofetch ls <repo> packages/core/src
```

**Phase 2: Search (search)**

Locate relevant code using search queries.

```bash
# Find where a function is defined
repofetch search "useCallback" -r <repo>

# Find across specific file types
repofetch search "createContext" -r <repo> --ext ts,tsx

# Find all usages of a specific pattern
repofetch search "export.*default" -r <repo> --ext ts
```

**Phase 3: Read (read)**

Retrieve full file contents for analysis.

```bash
# Single file
repofetch read <repo> packages/core/src/index.ts

# Multiple files in one command (batched)
repofetch read <repo> packages/core/src/index.ts packages/core/src/types.ts packages/core/src/utils.ts

# Specific line range
repofetch read <repo> packages/core/src/index.ts --line 100-200
```

**Phase 4: Analyze**

With the retrieved code in context, perform analysis:
- Explain functionality
- Identify patterns
- Compare implementations
- Suggest modifications
- Document findings

### 4.2 Deep Research Workflow (explain)

For complex questions requiring multi-file investigation.

```bash
repofetch explain <repo> "How does error handling work in the middleware layer?"
```

The `explain` command autonomously:
1. Searches for relevant code patterns
2. Reads key files
3. Synthesizes findings
4. Returns structured analysis

### 4.3 Iterative Exploration Workflow

For exploratory tasks where the agent does not know the target in advance.

```
1. repofetch tree <repo> --depth 2
   -> Identifies "packages" directory

2. repofetch ls <repo> packages
   -> Identifies "packages/api" subdirectory

3. repofetch ls <repo> packages/api/src
   -> Identifies handler files

4. repofetch search "validate" -r <repo>
   -> Finds validation logic

5. repofetch read <repo> packages/api/src/validate.ts
   -> Retrieves full implementation
```

### 4.4 Alias-Based Workflow

For agents working with multiple repositories.

```bash
# Setup aliases at session start
repofetch alias set api owner/api-service
repofetch alias set lib owner/shared-library
repofetch alias set app owner/frontend-app

# Use aliases throughout
repofetch tree api --depth 2
repofetch search "authenticate" -r lib --ext ts
repofetch read app packages/app/src/Auth.ts
```

---

## 5. Output Formats

### 5.1 JSON Output Structure

All commands return JSON. The structure varies by command but follows consistent patterns.

**Success Response Pattern**

```json
{
  "status": "success",
  "data": { ... }
}
```

**Error Response Pattern**

```json
{
  "status": "error",
  "error": {
    "code": "RATE_LIMIT_EXCEEDED",
    "message": "GitHub API rate limit exceeded. Retry after 3600 seconds."
  }
}
```

### 5.2 Per-Command Output Schemas

**ls Command Schema**

```typescript
{
  repo: string;
  path: string;
  items: Array<{
    n: string;  // name
    t: "f" | "d";  // type: file or directory
    s?: number;  // size in bytes (files only)
  }>;
}
```

**search Command Schema**

```typescript
{
  query: string;
  total_matches: number;
  matches: Array<{
    path: string;
    line: number;
    fragment: string;
  }>;
}
```

**read Command Schema**

```typescript
{
  repo: string;
  files: Array<{
    path: string;
    content: string;
    sha: string;
    source_url?: string;
  }>;
}
```

**tree Command Schema**

```typescript
{
  repo: string;
  resolved: string;
  tree: Record<string, any>;  // Nested structure
}
```

### 5.3 Token Optimization Tips

**Minimize Output Volume**

1. **Use depth limits on tree**
   ```bash
   # Bad: Full tree (expensive)
   repofetch tree <repo>

   # Good: Limited depth (focused)
   repofetch tree <repo> --depth 2
   ```

2. **Search for fragments, not files**
   ```bash
   # Bad: Read entire file to find something
   repofetch read <repo> file.ts

   # Good: Search first, then read specific line ranges
   repofetch search "pattern" -r <repo>
   repofetch read <repo> file.ts --line 50-100
   ```

3. **Batch file reads**
   ```bash
   # Bad: Multiple round-trips
   repofetch read <repo> file1.ts
   repofetch read <repo> file2.ts
   repofetch read <repo> file3.ts

   # Good: Single command
   repofetch read <repo> file1.ts file2.ts file3.ts
   ```

4. **Use aliases to shorten commands**
   ```bash
   # Bad: Full repository names every time
   repofetch search "pattern" -r very-long-org-name/very-long-repo-name

   # Good: Short aliases
   repofetch alias set myrepo very-long-org-name/very-long-repo-name
   repofetch search "pattern" -r myrepo
   ```

5. **Use `--copy` to avoid file system writes**
   ```bash
   repofetch ls <repo> -c  # Direct to clipboard, no file I/O
   ```

### 5.4 Token Counting

repofetch can optionally append token counts to output for context tracking:

```bash
repofetch read <repo> <path> --count-tokens
```

Output includes:

```json
{
  "repo": "owner/repo",
  "files": [...],
  "tokens_estimate": 1450
}
```

<!-- Tokens: 1450 -->

---

## 6. Configuration

### 6.1 Configuration File Location

repofetch stores configuration in the XDG-compliant directory:

| Platform | Location |
|----------|----------|
| Linux/macOS | `~/.config/repofetch/` |
| Windows | `%APPDATA%/repofetch/` |

### 6.2 Configuration Files

**aliases.json**

Stored aliases for repository shortcuts.

```json
{
  "react": "facebook/react",
  "next": "vercel/next.js",
  "lodash": "lodash/lodash"
}
```

**config.json** (optional)

Global configuration options.

```json
{
  "defaultDepth": 3,
  "outputFormat": "json",
  "tokenCounting": false,
  "cacheEnabled": true,
  "cacheTTL": 3600
}
```

**auth.json** (internal)

Stores encrypted GitHub token. Do not edit manually.

### 6.3 Alias Management

Aliases are the primary configuration mechanism. They map short names to repository identifiers.

**Storage Location**

```
~/.config/repofetch/aliases.json
```

**Creating Aliases**

```bash
repofetch alias set <shortname> <owner/repo>
```

**Listing Aliases**

```bash
repofetch alias list
```

**Removing Aliases**

```bash
repofetch alias rm <shortname>
```

### 6.4 Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `REPOFETCH_TOKEN` | GitHub Personal Access Token | (none) |
| `REPOFETCH_CONFIG_DIR` | Override configuration directory | Platform default |
| `REPOFETCH_CACHE_DIR` | Override cache directory | Platform default |

---

## 7. Error Handling

### 7.1 Error Response Format

All errors follow a consistent JSON structure:

```json
{
  "status": "error",
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable description",
    "details": { ... }
  }
}
```

### 7.2 Error Codes Reference

| Code | HTTP Status | Description | Resolution |
|------|-------------|-------------|------------|
| `AUTH_REQUIRED` | 401 | No authentication token provided | Run `repofetch auth login` |
| `INVALID_TOKEN` | 401 | Token is invalid or expired | Regenerate token at GitHub settings |
| `TOKEN_SCOPE_INSUFFICIENT` | 403 | Token lacks required scope | Recreate token with `repo` scope |
| `REPO_NOT_FOUND` | 404 | Repository does not exist or is private | Verify repository URL and access |
| `PATH_NOT_FOUND` | 404 | Path does not exist in repository | Check path spelling and case |
| `FILE_TOO_LARGE` | 413 | File exceeds 1MB limit | Use GitHub blob API directly |
| `RATE_LIMIT_EXCEEDED` | 429 | API rate limit exceeded | Wait for reset or authenticate |
| `SEARCH_UNAVAILABLE` | 503 | GitHub search API unavailable | Retry after delay |
| `NETWORK_ERROR` | - | Connection failed | Check network and proxy settings |
| `INVALID_JSON` | - | Response parsing failed | Report as bug |
| `ALIAS_NOT_FOUND` | - | Referenced alias does not exist | Use `alias list` to check available |

### 7.3 Error Handling Examples

**Authentication Error**

```json
{
  "status": "error",
  "error": {
    "code": "AUTH_REQUIRED",
    "message": "GitHub authentication required for search operations. Run 'repofetch auth login' to authenticate."
  }
}
```

**Rate Limit Error**

```json
{
  "status": "error",
  "error": {
    "code": "RATE_LIMIT_EXCEEDED",
    "message": "GitHub API rate limit exceeded.",
    "details": {
      "remaining": 0,
      "limit": 5000,
      "resets_at": "2024-01-15T15:00:00Z",
      "retry_after_seconds": 1847
    }
  }
}
```

**Repository Not Found**

```json
{
  "status": "error",
  "error": {
    "code": "REPO_NOT_FOUND",
    "message": "Repository 'owner/nonexistent' not found or not accessible.",
    "details": {
      "attempted_repo": "owner/nonexistent",
      "is_private": false
    }
  }
}
```

### 7.4 Retry Logic

For transient errors (rate limiting, network issues), implement exponential backoff:

```javascript
async function fetchWithRetry(command, maxRetries = 3) {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    const result = await exec(command);

    if (result.status === 'success') return result;

    if (result.error.code === 'RATE_LIMIT_EXCEEDED') {
      const retryAfter = result.error.details.retry_after_seconds;
      await sleep(retryAfter * 1000);
      continue;
    }

    if (result.error.code === 'NETWORK_ERROR') {
      const backoff = Math.pow(2, attempt) * 1000;
      await sleep(backoff);
      continue;
    }

    // Non-retryable error
    throw new Error(result.error.message);
  }
  throw new Error('Max retries exceeded');
}
```

---

## 8. Performance Tips

### 8.1 Minimizing API Calls

**Use Batched Operations**

```bash
# Bad: 3 separate API calls
repofetch read <repo> file1.ts
repofetch read <repo> file2.ts
repofetch read <repo> file3.ts

# Good: 1 API call
repofetch read <repo> file1.ts file2.ts file3.ts
```

**Use Search Before Read**

```bash
# Bad: Read many files hoping to find relevant code
repofetch read <repo> file1.ts file2.ts file3.ts file4.ts file5.ts

# Good: Search first to narrow down
repofetch search "specificFunction" -r <repo>
# -> Found in file3.ts and file5.ts
repofetch read <repo> file3.ts file5.ts
```

**Use Depth Limits on Tree**

```bash
# Bad: Full tree with 10+ depth levels
repofetch tree <repo>

# Good: Shallow tree focused on area of interest
repofetch tree <repo> --depth 2
```

### 8.2 Caching Strategy

**Enable Local Caching**

Configure caching in `~/.config/repofetch/config.json`:

```json
{
  "cacheEnabled": true,
  "cacheTTL": 3600
}
```

**Cache Invalidation**

Cache entries are invalidated by:
- Time-to-live expiration (default: 1 hour)
- Explicit cache clear: `repofetch cache clear`
- Repository SHA change (automatic detection)

**Manual Cache Management**

```bash
# Clear all cache
repofetch cache clear

# Clear specific repository cache
repofetch cache clear owner/repo
```

### 8.3 Rate Limit Optimization

**Authenticated vs Unauthenticated**

| Metric | Unauthenticated | Authenticated |
|--------|-----------------|----------------|
| Standard API | 60/hour | 5,000/hour |
| Search API | Unavailable | 30/hour |

**Monitor Rate Limits**

```bash
repofetch auth --status
```

**Priority Queuing**

When rate limits are low, prioritize:
1. Read operations (essential)
2. Tree/ls operations (architecture)
3. Search operations (can be deferred)

### 8.4 Parallel Execution

For multiple independent commands, execute in parallel:

```bash
# Sequential (slow)
repofetch read <repo> file1.ts
repofetch read <repo> file2.ts
repofetch read <repo> file3.ts

# Parallel (fast)
# In bash:
repofetch read <repo> file1.ts &
repofetch read <repo> file2.ts &
repofetch read <repo> file3.ts &
wait
```

### 8.5 Alias Optimization

Aliases reduce command string length, which matters for:
- Token consumption in AI prompts
- Shell history storage
- Script readability

```bash
# Before alias optimization
repofetch search "pattern" -r very-long-org-name/very-long-repo-name

# After alias optimization
repofetch alias set short very-long-org-name/very-long-repo-name
repofetch search "pattern" -r short
```

---

## 9. Integration Examples

### 9.1 Claude Agent Tool Definition

When configuring Claude as an AI agent, include this tool definition:

```json
{
  "tools": [
    {
      "name": "repofetch",
      "description": "Execute repofetch CLI commands to explore GitHub repositories. Use for listing directories (ls), searching code (search), reading file contents (read), viewing repository structure (tree), and managing aliases (alias).",
      "commands": [
        {
          "name": "ls",
          "description": "List files and directories in a repository",
          "syntax": "repofetch ls <owner/repo> [path]",
          "example": "repofetch ls facebook/react packages/react-reconciler/src"
        },
        {
          "name": "search",
          "description": "Search code across a repository using GitHub search",
          "syntax": "repofetch search \"<query>\" -r <owner/repo> [--ext <extensions>]",
          "example": "repofetch search \"createContext\" -r facebook/react --ext ts,tsx"
        },
        {
          "name": "read",
          "description": "Read full content of files",
          "syntax": "repofetch read <owner/repo> <path1> [path2]...",
          "example": "repofetch read facebook/react packages/react/index.js"
        },
        {
          "name": "tree",
          "description": "View repository directory structure",
          "syntax": "repofetch tree <owner/repo> [--depth <n>]",
          "example": "repofetch tree facebook/react --depth 2"
        },
        {
          "name": "alias",
          "description": "Manage repository aliases",
          "syntax": "repofetch alias set|list|rm <name> [repo]",
          "example": "repofetch alias set react facebook/react"
        },
        {
          "name": "explain",
          "description": "Deep analysis of repository functionality",
          "syntax": "repofetch explain <repo> \"<question>\"",
          "example": "repofetch explain react \"How does the use() hook work?\""
        },
        {
          "name": "auth",
          "description": "Check authentication status",
          "syntax": "repofetch auth --status",
          "example": "repofetch auth --status"
        }
      ]
    }
  ]
}
```

### 9.2 MCP Integration for Claude Code

Add to your Claude Code configuration:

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

### 9.3 Python Script Integration

```python
import subprocess
import json
import sys

def repofetch(command: str, args: list) -> dict:
    """Execute repofetch command and return parsed JSON."""
    cmd = ["repofetch", command] + args
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        print(f"Error: {result.stderr}", file=sys.stderr)
        sys.exit(1)
    return json.loads(result.stdout)

# Example usage
result = repofetch("search", ["createContext", "-r", "facebook/react", "--ext", "ts"])
for match in result["matches"]:
    print(f"{match['path']}:{match['line']} - {match['fragment']}")
```

### 9.4 Node.js Integration

```javascript
import { execSync } from 'child_process';
import JSON from 'json';

function repofetch(command, args) {
  const cmd = ['repofetch', command, ...args];
  const output = execSync(cmd.join(' '));
  return JSON.parse(output);
}

// Example usage
const result = repofetch('search', ['createContext', '-r', 'facebook/react', '--ext', 'ts']);
result.matches.forEach(match => {
  console.log(`${match.path}:${match.line} - ${match.fragment}`);
});
```

### 9.5 Shell Aliases for Common Tasks

Add to your `.bashrc` or `.zshrc`:

```bash
# Quick repository exploration
alias rfl='repofetch ls'
alias rft='repofetch tree'
alias rfs='repofetch search'

# Repository-specific shortcuts
alias rfr='repofetch read'

# Auth check
alias rfa='repofetch auth --status'

# List and search with pretty output
alias rfl='repofetch ls | jq .'
alias rfs='repofetch search | jq .'
```

### 9.6 CI/CD Integration

**.github/workflows/code-analysis.yml**

```yaml
name: Code Analysis
on: [pull_request]

jobs:
  analyze:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Setup repofetch
        run: npm install -g repofetch

      - name: Authenticate
        run: echo ${{ secrets.GITHUB_TOKEN }} | repofetch auth login

      - name: Analyze dependencies
        run: |
          repofetch tree ${{ github.repository }} --depth 2 > repository-structure.json

      - name: Search for security patterns
        run: |
          repofetch search "eval(" -r ${{ github.repository }} --ext js > security-scan.json
          repofetch search "password =" -r ${{ github.repository }} >> security-scan.json
```

---

## 10. Comparison

### 10.1 repofetch vs git clone

| Aspect | git clone | repofetch |
|--------|----------|----------|
| Local storage | Full repository (often hundreds of MB) | Zero bytes |
| Setup time | Minutes (network transfer) | Seconds (API call) |
| Data freshness | Static (until pull) | Always current (real-time API) |
| Selective access | Requires full clone | Surgical file access |
| Context for AI | Entire repo (wastes tokens) | Only requested files |
| Private repos | Native support | Requires PAT with repo scope |
| Offline access | Full support | No offline capability |
| git operations | Full support | Read-only API access |
| Large repositories | Problematic (monorepos) | No issue (API pagination) |

**When to use git clone instead:**
- Full development work (commits, branches)
- Running tests or builds
- Offline development
- Need complete git history

**When to use repofetch:**
- AI context preparation
- Quick code exploration
- Multi-repository analysis
- No local storage desired

### 10.2 repofetch vs GitHub UI

| Aspect | GitHub UI | repofetch |
|--------|-----------|-----------|
| Access method | Browser | CLI |
| Output format | HTML (requires scraping) | JSON (structured) |
| Batch operations | Manual (one file at a time) | Multi-file in single command |
| Search | Web interface only | Command-line search |
| AI integration | Requires clipboard/manual | Direct JSON output |
| Automation | Limited (API tokens) | Full CLI automation |
| Rate limits | Web interface separate | API rate limits |
| Token consumption | Human browsing optimized | AI-optimized |
| Source citations | Manual URL copying | Automatic `source_url` field |

**When to use GitHub UI instead:**
- Human browsing and exploration
- Visual diffs and commit history
- Managing repository settings
- Pull request reviews
- Issue creation and management

**When to use repofetch:**
- AI-assisted development
- Scripted workflows
- Multi-file analysis
- Integration with AI agents

### 10.3 repofetch vs GitHub API (Direct)

| Aspect | Direct GitHub API | repofetch |
|--------|-------------------|----------|
| Authentication | Manual token management | `repofetch auth login` |
| Rate limit handling | Manual implementation | Automatic handling |
| Output parsing | Raw JSON response | Structured JSON with abbreviations |
| Token optimization | Full field names | Abbreviated keys |
| Alias management | None | Built-in alias system |
| Error codes | Raw HTTP errors | Structured error codes |
| Multi-file batch | Multiple requests | Single command |
| Tree traversal | Manual recursive implementation | Built-in tree command |
| Search API | Complex query syntax | Simplified command interface |

**When to use GitHub API directly instead:**
- Need write operations (issues, PRs, commits)
- Complex GraphQL queries
- Organizational API management
- webhook integrations

**When to use repofetch:**
- Read-only repository exploration
- AI context preparation
- Simplified CLI workflow

### 10.4 Summary Use Cases

| Scenario | Recommended Tool |
|----------|------------------|
| I want AI to understand my codebase | repofetch |
| I need to clone and edit code | git clone |
| I'm browsing repos as a human | GitHub UI |
| I need to create issues or PRs | GitHub CLI or API |
| I need git history and diffs | git clone |
| I'm building an AI agent workflow | repofetch |
| I need offline access to code | git clone |
| I need write operations to repos | GitHub CLI/API |

---

## Appendix A: Quick Reference

### Command Summary

| Command | Purpose | Authentication |
|---------|---------|----------------|
| `repofetch ls <repo> [path]` | List directory | Optional |
| `repofetch search "<query>" -r <repo>` | Search code | Required |
| `repofetch read <repo> <paths...>` | Read files | Optional |
| `repofetch tree <repo> [--depth N]` | View structure | Optional |
| `repofetch alias set <name> <repo>` | Create alias | Optional |
| `repofetch alias list` | List aliases | Optional |
| `repofetch alias rm <name>` | Remove alias | Optional |
| `repofetch explain <repo> "<question>"` | Deep analysis | Required |
| `repofetch auth login` | Authenticate | - |
| `repofetch auth --status` | Check status | - |
| `repofetch mcp-start` | Start MCP mode | Optional |

### Configuration Locations

| Platform | Path |
|----------|------|
| Linux | `~/.config/repofetch/` |
| macOS | `~/.config/repofetch/` |
| Windows | `%APPDATA%/repofetch/` |

### File: `~/.config/repofetch/aliases.json`

```json
{
  "aliases": {
    "shortname": "owner/repo"
  }
}
```

---

## Appendix B: Exit Codes

| Code | Meaning |
|------|--------|
| 0 | Success |
| 1 | General error |
| 2 | Authentication required |
| 3 | Rate limit exceeded |
| 4 | Resource not found |
| 5 | Invalid arguments |
| 126 | Command not found (installation issue) |
| 127 | repofetch not installed |

---

## Appendix C: Related Documentation

- [PROJECT.md](../PROJECT.md) - Project overview and technical details
- [CONTRIBUTING.md](../../CONTRIBUTING.md) - Contribution guidelines
- [SECURITY.md](../../SECURITY.md) - Security policy
- [GitHub API Documentation](https://docs.github.com/en/rest) - Upstream API reference

---

*Document Version: 1.0.0*
*Last Updated: 2024*
