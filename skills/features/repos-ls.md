# Feature: List Repository Contents (`repos.ls`)

Lists the contents of a directory in a GitHub repository.

## Command Line Usage

```bash
repofetch ls <owner/repo> [path]
```

## SDK Usage

```typescript
import { createClient } from '@nesalia/repofetch-sdk';

const client = await createClient({ token: process.env.GITHUB_TOKEN });
const result = await client.repos.ls('owner/repo', 'src');

// Result handling
if (result.ok) {
  for (const item of result.value.items) {
    console.log(item.type === 'dir' ? '[DIR]' : '[FILE]', item.name);
  }
}
```

## Return Type

```typescript
interface RepositoryContentsResult {
  repo: string;           // Owner/repo format
  path: string;          // Requested path
  truncated: boolean;    // Whether results were truncated
  items: RepositoryItem[];
}

interface RepositoryItemBase {
  name: string;
  sha?: string;
  sourceUrl: string;      // Direct link to the item
}

interface FileItem extends RepositoryItemBase {
  type: 'file';
  size: number;
}

interface DirectoryItem extends RepositoryItemBase {
  type: 'dir';
}

type RepositoryItem = FileItem | DirectoryItem;
```

## GitHub API Endpoint

```
GET /repos/{owner}/{repo}/contents/{path}
```

Uses GitHub's Contents API. If no path is provided, lists root directory.

## Error Handling

Returns `NotFoundError` if repository or path does not exist. Returns `RateLimitError` if GitHub rate limit is exceeded.

## Use Cases

- Browse repository structure without cloning
- Find files in a specific directory
- Check if a path exists before attempting to read it
- Build file trees incrementally

## Notes

- Directories do not have a `size` property
- The `sha` field can be used for subsequent operations like reading file content
- `sourceUrl` points directly to the GitHub web UI for that item
