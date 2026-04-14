# Feature: Repository Tree (`tree.getTree`)

Retrieves the directory tree structure of a GitHub repository.

## Command Line Usage

```bash
repofetch tree <owner/repo> [options]

Options:
  --depth <n>      Maximum depth to traverse (default: 3)
  --branch <name>  Target branch (default: main)
```

## SDK Usage

```typescript
import { createClient } from '@nesalia/repofetch-sdk';

const client = await createClient({ token: process.env.GITHUB_TOKEN });
const result = await client.tree.getTree('owner/repo', {
  depth: 4,
  branch: 'main'
});

if (result.ok) {
  console.log('Tree of', result.value.repo);
  console.log('Resolved branch:', result.value.resolved);
  console.log('Truncated:', result.value.truncated);
  // result.value.tree is a nested object structure
}
```

## Return Type

```typescript
interface TreeResult {
  repo: string;           // Repository identifier
  resolved: string;       // Resolved branch name (may differ from requested)
  tree: TreeNode;         // Nested tree structure
  truncated: boolean;     // Whether tree was truncated due to size
}

interface TreeNode {
  [name: string]: 'file' | TreeNode;
  // Keys are file/directory names
  // Values are 'file' for files, or nested TreeNode for directories
}
```

## GitHub API Endpoint

Uses GitHub's Git Trees API:

```
GET /repos/{owner}/{repo}/git/trees/{tree_sha}?recursive=1
```

Then constructs the tree client-side with the specified depth limit.

## Tree Structure Format

```typescript
// Example tree structure
{
  "src": {
    "index.ts": "file",
    "components": {
      "Button.tsx": "file",
      "Modal.tsx": "file"
    }
  },
  "package.json": "file",
  "README.md": "file"
}
```

## Error Handling

- Returns `NotFoundError` if repository or branch does not exist
- Returns `RateLimitError` if rate limited
- Returns `ServerError` for GitHub API errors

## Use Cases

- Visualize repository structure
- Find where certain files are located
- Understand project organization
- Navigate large repositories without cloning

## Depth Limitation

The `depth` parameter limits how deep the recursive tree is built:
- `depth: 1` - Only root level files and directories
- `depth: 2` - Root + one level of subdirectories
- `depth: 3` - Default, good balance for overview
- `depth: 10` - Very deep traversal (use with caution)

## Notes

- Empty directories are not included in the tree
- Large repositories may return truncated results
- The `resolved` field shows the actual branch SHA/commit used
- Symbolic links are not specially handled
