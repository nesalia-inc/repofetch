# Migration from CLI to SDK

If you are currently using the repofetch CLI and want to switch to the SDK:

| CLI Command | SDK Equivalent |
|-------------|-----------------|
| `repofetch ls owner/repo path` | `client.repos.ls('owner/repo', 'path')` |
| `repofetch read owner/repo path1 path2` | `client.repos.read('owner/repo', 'path1', 'path2')` |
| `repofetch tree owner/repo --depth 3` | `client.tree.getTree('owner/repo', { depth: 3 })` |
| `repofetch search "query" -r owner/repo` | `client.search.search('query', { repo: 'owner/repo' })` |
| `repofetch auth --status` | `client.auth.getStatus()` |

## Functional Approach

The SDK uses a functional approach with factory functions instead of class constructors:

```typescript
// Instead of: new GitHubClient(config)
import { createClient } from '@nesalia/repofetch-sdk';

const client = createClient({
  token: process.env.GITHUB_TOKEN,
});
```

## Migration Examples

### Listing Repositories

**CLI:**
```bash
repofetch ls facebook/react packages/react
```

**SDK:**
```typescript
const result = await client.repos.ls('facebook/react', 'packages/react');

if (result.ok) {
  result.value.items.forEach(item => {
    console.log(`${item.type === 'dir' ? '[DIR]' : '[FILE]'} ${item.name}`);
  });
}
```

### Reading Files

**CLI:**
```bash
repofetch read owner/repo src/index.ts src/types.ts
```

**SDK:**
```typescript
const result = await client.repos.read('owner/repo', 'src/index.ts', 'src/types.ts');

if (result.ok) {
  result.value.files.forEach(file => {
    console.log(`--- ${file.path} ---`);
    console.log(file.content);
  });
}
```

### Getting Tree

**CLI:**
```bash
repofetch tree owner/repo --depth 3
```

**SDK:**
```typescript
const result = await client.tree.getTree('owner/repo', { depth: 3 });

if (result.ok) {
  console.log(JSON.stringify(result.value.tree, null, 2));
}
```

### Searching Code

**CLI:**
```bash
repofetch search "createContext" -r facebook/react --ext ts tsx
```

**SDK:**
```typescript
const result = await client.search.search('createContext', {
  repo: 'facebook/react',
  extensions: ['ts', 'tsx'],
});

if (result.ok) {
  result.value.matches.forEach(match => {
    console.log(`${match.path}:${match.line}`);
    console.log(match.fragment);
  });
}
```

### Checking Auth Status

**CLI:**
```bash
repofetch auth --status
```

**SDK:**
```typescript
const result = await client.auth.getStatus();

if (result.ok) {
  console.log(`Logged in as: ${result.value.user}`);
  console.log(`Core rate limit: ${result.value.rateLimits.core.remaining}/${result.value.rateLimits.core.limit}`);
}
```

## Standalone Functions

For more granular control, you can use standalone functions directly:

```typescript
import { reposLs, createContext } from '@nesalia/repofetch-sdk';

const ctx = createContext({ token: process.env.GITHUB_TOKEN });

// Direct function call
const result = await reposLs(ctx, 'owner/repo', 'src/lib');
```

This is useful when you only need a single operation and want to avoid creating a client instance.
