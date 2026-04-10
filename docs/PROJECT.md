# repofetch

**Bridge the gap between GitHub source code and your AI context.**

A CLI tool that acts as an intermediary with GitHub, enabling AI agents (like Claude) to analyze source code without requiring a full local clone of repositories.

## The Problem

AI agents like Claude have theoretical knowledge of packages through their training data and documentation. However, when it comes to specific implementations or recent versions, they often hallucinate. The traditional solution—cloning all necessary repositories locally—creates clutter and doesn't scale.

**repofetch** solves this by providing surgical code extraction via the GitHub API, delivering only the relevant context to your AI agent.

---

## Core Concept

Every output is wrapped in XML-like tags or JSON, optimized for LLM parsing and context injection. The CLI does not use `git clone`; it uses:

- **GitHub Contents API** — for `ls` and `read` operations
- **GitHub Search API** — for global `grep`/`search` operations
- **GitHub Trees API** — for directory structure crawling

---

## Installation & Setup

```bash
# Install via npm
npm install -g repofetch

# Setup GitHub Token (required for search and higher rate limits)
repofetch auth --login
```

---

## Command Reference

### 1. Directory Listing — `ls`

Explore repository structure without downloading files.

```bash
repofetch ls <owner/repo> [path]
```

**AI-Ready JSON Output:**

```json
{
  "repo": "facebook/react",
  "path": "src/lib",
  "items": [
    {"n": "index.ts", "t": "f", "s": 1240},
    {"n": "utils", "t": "d"},
    {"n": "types.d.ts", "t": "f", "s": 450}
  ]
}
```

*(Keys abbreviated: n=name, t=type [f=file, d=dir], s=size in bytes)*

---

### 2. Global Code Search — `search`

Uses GitHub's Code Search API to locate implementations across the entire repository.

```bash
repofetch search "<query>" -r <owner/repo> [--ext ts,tsx]
```

**AI-Ready JSON Output:**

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
    }
  ]
}
```

---

### 3. Multi-File Retrieval — `read`

Fetch full raw content of one or more files. Multiple files can be requested in a single command to reduce round-trips.

```bash
repofetch read <owner/repo> <path1> [path2] [path3]
```

**AI-Ready JSON Output:**

```json
{
  "repo": "facebook/react",
  "files": [
    {
      "path": "packages/react/src/index.js",
      "content": "export const version = '19.0.0';\n...",
      "sha": "a1b2c3d4..."
    },
    {
      "path": "packages/react/src/types.d.ts",
      "content": "export type Config = { ... }",
      "sha": "e5f6g7h8..."
    }
  ]
}
```

---

### 4. Tree View — `tree`

Bird's-eye view of project architecture (depth-limited to save tokens).

```bash
repofetch tree <owner/repo> --depth 3
```

**AI-Ready JSON Output:**

```json
{
  "repo": "facebook/react",
  "resolved": "facebook/react",
  "tree": {
    "src": {
      "components": ["Button.tsx", "Input.tsx"],
      "hooks": ["useAuth.ts"],
      "index.ts": "file"
    },
    "package.json": "file"
  }
}
```

---

### 5. Alias Management — `alias`

Define short names for frequently analyzed repositories to reduce token usage.

```bash
# Set an alias
repofetch alias set react facebook/react
repofetch alias set next vercel/next.js

# List all aliases
repofetch alias list

# Remove an alias
repofetch alias rm react
```

Once set, use the alias anywhere in commands:

```bash
repofetch tree react --depth 2
repofetch ls react/packages/react-reconciler
repofetch read react packages/react/index.js
```

Aliases are stored in `~/.config/repofetch/aliases.json`.

---

### 6. Deep Analysis — `explain` (Sub-Agent Mode)

Launches a specialized sub-agent that iteratively uses `ls`, `search`, and `read` to research a topic and return a structured analysis.

```bash
repofetch explain <repo> "<question>"
```

**Example:**

```bash
repofetch explain react "How does the use() hook work internally?"
```

**Response:**

```json
{
  "subject": "react",
  "query": "How does the use() hook work internally?",
  "summary": "The use() hook handles Promises and Contexts by throwing a 'suspense' trigger if the value is not ready...",
  "key_files": [
    "packages/react-reconciler/src/ReactFiberHooks.js",
    "packages/shared/ReactSharedInternals.js"
  ],
  "technical_details": {
    "mechanism": "Suspense-based unwrapping",
    "supported_types": ["Promise", "Context"]
  },
  "sources": [
    {
      "path": "packages/react-reconciler/src/ReactFiberHooks.js",
      "lines": "1200-1250"
    }
  ]
}
```

---

### 7. MCP Server Mode — `mcp-start`

Start a JSON-RPC server for MCP clients, allowing AI agents to directly own the repofetch tools.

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

### 8. Authentication Check — `auth`

Verify access level and rate limits.

```bash
repofetch auth --status
```

**Response:**

```json
{
  "authenticated": true,
  "user": "octocat",
  "rate_limit_remaining": 4998
}
```

---

## Full Command Interface

| Command | Description | Use Case |
|---------|-------------|----------|
| `ls <repo> [path]` | List files and directories | Understanding folder structure |
| `search "<query>" -r <repo>` | Search code globally | Finding where a function is defined |
| `read <repo> <paths...>` | Get full raw content of files | Analyzing logic or refactoring |
| `tree <repo> --depth N` | Recursive tree of the repo | Getting project architecture |
| `alias set <name> <repo>` | Create a shortcut alias | Reducing token usage |
| `explain <repo> "<question>"` | Sub-agent deep research | High-level architectural understanding |
| `mcp-start` | Start MCP JSON-RPC server | Direct tool ownership by agents |

---

## Agent Workflow Example

**User asks:** "How is Zod validation handled in this repo?"

**Agent reasoning loop:**

```
1. repofetch search "zod" -r my-repo/api
   → Found match in src/middleware/validate.ts

2. repofetch read my-repo/api src/middleware/validate.ts
   → Returns full source code

3. Agent analyzes and responds to user
```

---

## Advanced Options

| Flag | Description |
|------|-------------|
| `-c, --copy` | Copy output directly to system clipboard |
| `-o, --output <file>` | Save output to a specific file |
| `--line <range>` | Fetch specific lines (e.g., "10-50") |
| `--json` | Force JSON output for programmatic use |

---

## Technical Constraints & Notes

1. **GitHub Search API requires authentication** — A Personal Access Token (PAT) is mandatory for search operations.

2. **File size limit** — Files over 1MB must be fetched via the Git Blobs API.

3. **Search result cap** — GitHub limits search results to 1,000 items with a lower rate limit than standard requests.

4. **Token counting** — Optional: repofetch can append `<!-- Tokens: 1450 -->` to outputs so the AI knows context consumption.

5. **Source URLs** — Each retrieved file includes a `source_url` field allowing the AI to cite sources.

---

## AI Tool Definition (for Claude/GPT prompts)

```
You have access to repofetch CLI. To explore an unfamiliar library:

  - Use repofetch ls <repo> [path]     to see directory structure
  - Use repofetch search "<text>" -r <repo>    to find specific code
  - Use repofetch read <repo> <paths...>    to read full source files
  - Use repofetch tree <repo> --depth N    for project architecture overview
```

---

## Why This Solves the Problem

| Traditional Approach | repofetch Approach |
|---------------------|---------------------|
| Clone 50 repos locally | No local clutter |
| Send entire repo to AI (context overflow) | Send only relevant logic |
| Potentially outdated (stale clone) | Fetches main/tag in real-time |
| One file at a time via GitHub UI | Multi-file fetch in single command |
| Human-readable output (wastes tokens) | JSON-minified, LLM-optimized |
