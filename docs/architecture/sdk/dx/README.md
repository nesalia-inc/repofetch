# SDK Developer Experience Guide

## Overview

The `@nesalia/repofetch-sdk` provides programmatic access to GitHub repository data for TypeScript and JavaScript applications. It is the same SDK layer that powers the repofetch CLI, extracted for reuse in custom tools, scripts, and integrations.

This guide covers installation, configuration, and usage patterns for developers integrating the SDK into their projects.

## Quick Start

```typescript
import { createClient } from '@nesalia/repofetch-sdk';

// Create a client with your GitHub token
const client = createClient({
  token: process.env.GITHUB_TOKEN,
});

// List repository contents
const result = await client.repos.ls('facebook/react', 'packages/react/src');

if (result.ok) {
  console.log(result.value.items);
} else {
  console.error(result.error.message);
}
```

## Package Export

The SDK uses TypeScript's `exports` field in `package.json` for clear public API boundaries:

```typescript
// Only these are public exports
import {
  createClient,          // Factory function (replaces new GitHubClient)
  reposLs,              // List directory contents
  reposRead,            // Read file contents
  reposGetMetadata,     // Get repository metadata
  searchSearch,         // Search code
  treeGetTree,          // Get repository tree
  authGetStatus,        // Check auth status
  SdkError,             // Base error class
  NotFoundError,        // 404 errors
  RateLimitError,       // Rate limit errors
  AuthenticationError,  // Auth errors
} from '@nesalia/repofetch-sdk';

// Individual function exports are also available
import { reposLs, createContext } from '@nesalia/repofetch-sdk';

// Direct usage without client object
const ctx = createContext({ token: process.env.GITHUB_TOKEN });
const result = await reposLs(ctx, 'owner/repo', 'src/lib');
```

## Table of Contents

- [Installation](./installation.md) - Install the SDK and requirements
- [Configuration](./configuration.md) - Configure the client, environment variables, and GitHub Enterprise
- [ReposClient](./repos.md) - List directories, read files, and get repository metadata
- [SearchClient](./search.md) - Search code in repositories
- [TreeClient](./tree.md) - Get repository tree structure
- [AuthClient](./auth.md) - Check authentication status and rate limits
- [Error Handling](./errors.md) - Handle errors with Result types and error classes
- [Testing](./testing.md) - Test with custom fetch implementations
- [CLI to SDK Migration](./migration.md) - Map CLI commands to SDK equivalents
