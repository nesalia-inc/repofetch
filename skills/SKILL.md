---
name: repofetch
description: GitHub repository exploration toolkit. Query GitHub repos without cloning. Use when exploring codebases, finding files, searching code, or understanding repository structure.
when_to_use:
  - "How does this repo work?"
  - "Find files matching pattern"
  - "Show me the directory structure"
  - "Read file contents from GitHub"
  - "Search for code in a repository"
  - "What files are in this repo?"
disable-model-invocation: false
user-invocable: true
paths:
  - "**/*.ts"
  - "**/*.md"
---

# Repofetch Skills

repofetch is a CLI tool and SDK for querying GitHub repositories via the GitHub API without cloning them.

## Available Features

### Repository Operations

- [repos-ls.md](features/repos-ls.md) - List directory contents
- [repos-read.md](features/repos-read.md) - Read file contents
- [repos-metadata.md](features/repos-metadata.md) - Get repository metadata

### Code Exploration

- [search.md](features/search.md) - Search code within repositories
- [tree.md](features/tree.md) - View directory tree structure

### Authentication & Configuration

- [auth.md](features/auth.md) - Authentication and rate limit status
- [alias.md](features/alias.md) - Create shortcuts for repositories

### Internal Design

- [error-handling.md](features/error-handling.md) - Result pattern and error types

## Quick Reference

### CLI Commands

```bash
# List repository contents
repofetch ls <owner/repo> [path]

# Read file contents
repofetch read <owner/repo> <path1> [path2...]

# Search code
repofetch search "<query>" -r <owner/repo> [--ext ts] [--limit 30]

# Show tree structure
repofetch tree <owner/repo> [--depth 3] [--branch main]

# Manage aliases
repofetch alias set <name> <owner/repo>
repofetch alias list
repofetch alias rm <name>

# Authentication
repofetch auth status
repofetch auth set <token>
repofetch auth logout
```

### SDK Pattern

```typescript
import { createClient } from '@nesalia/repofetch-sdk';

const client = await createClient({ token: process.env.GITHUB_TOKEN });
const result = await client.repos.ls('owner/repo');

if (result.ok) {
  console.log(result.value.items);
} else {
  console.log(result.error.args.message);
}
```

## Project Structure

```
packages/
├── repofetch/          # CLI implementation
│   └── src/cli.ts      # Command handlers
└── sdk/                # @nesalia/repofetch-sdk
    └── src/
        ├── context.ts       # Client factory
        ├── types.ts         # TypeScript interfaces
        ├── sdk-errors.ts    # Error type definitions
        └── modules/
            ├── repos.ts     # ls, read, getMetadata
            ├── search.ts    # search
            ├── tree.ts     # getTree
            └── auth.ts    # getStatus
```

## Error Types

| Type | When |
|------|------|
| `NotFoundError` | Resource doesn't exist (404) |
| `AuthenticationError` | Invalid token (401) |
| `RateLimitError` | Rate limit exceeded |
| `AbuseRateLimitError` | Abuse prevention triggered |
| `PermissionError` | Insufficient permissions |
| `ServerError` | GitHub server error (5xx) |

See [error-handling.md](features/error-handling.md) for detailed documentation.
