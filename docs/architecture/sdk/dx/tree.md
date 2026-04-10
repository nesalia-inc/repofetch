# TreeClient

```typescript
const result = await client.tree.getTree('owner/repo', {
  depth: 3,
  branch: 'main',
});

if (result.ok) {
  console.log(JSON.stringify(result.value.tree, null, 2));
}
```

## How Trees Are Built

**Important:** GitHub's Trees API does not support a `depth` parameter. The SDK must recursively fetch the full tree and build the depth-limited view client-side.

### API Limitations

The GitHub Trees API enforces hard limits:

| Limit | Value |
|-------|-------|
| Maximum entries per tree | 100,000 |
| Maximum response size | 7 MB |
| `truncated` flag | Set when limits are exceeded |

When `truncated: true` is returned by the API, the response is incomplete. The SDK should:
1. Return a partial tree with a warning
2. Or fall back to recursive sub-tree fetching for specific paths

## Response Types

```typescript
interface TreeResult {
  /** Repository identifier (owner/repo) */
  repo: string;
  /** The commit SHA that the branch resolved to */
  resolved: string;
  /** The file tree structured by path */
  tree: {
    [name: string]: 'file' | TreeNode;
  };
  /** Set to true if tree was truncated by GitHub API limits */
  truncated: boolean;
}

interface TreeNode {
  [name: string]: 'file' | TreeNode;
}
```

## Depth Parameter

The `depth` parameter controls how deep the SDK structures the tree output:

- `depth: 1` - Only immediate children shown, deeper paths as `'file'` strings
- `depth: 2` - Two levels deep
- `depth: undefined` - Full depth (subject to API limits)

## Directory 1,000 File Limit

For directory listings exceeding 1,000 files, use the Trees API instead of the Contents API. See [ReposClient](./repos.md#directory-1-000-file-limit) for details on detecting truncation.

## Handling Truncation

```typescript
const result = await client.tree.getTree('owner/repo', { branch: 'main' });

if (result.ok) {
  if (result.value.truncated) {
    console.warn('Tree was truncated due to API limits (100k entries or 7MB)');
    // Consider fetching sub-trees for specific directories
  }
}
```

## Standalone Function Usage

For more granular control, you can use the standalone function directly:

```typescript
import { treeGetTree, createContext } from '@nesalia/repofetch-sdk';

const ctx = createContext({ token: process.env.GITHUB_TOKEN });

const result = await treeGetTree(ctx, 'owner/repo', { depth: 3, branch: 'main' });
```
