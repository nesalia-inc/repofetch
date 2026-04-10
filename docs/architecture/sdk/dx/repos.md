# ReposClient

## Listing Directory Contents

```typescript
const result = await client.repos.ls('owner/repo', 'src/lib');

if (result.ok) {
  const { repo, path, items } = result.value;
  // items: Array<FileItem | DirectoryItem>
}
```

**Response type:**

```typescript
interface RepositoryContentsResult {
  repo: string;
  path: string;
  /** Set to true if results were truncated at 1,000 files */
  truncated: boolean;
  items: Array<{
    name: string;
    type: 'file' | 'dir';
    size?: number;      // files only
    sha?: string;       // files only
    sourceUrl: string;
  }>;
}
```

### Directory 1,000 File Limit

**Important:** GitHub's Contents API returns a maximum of **1,000 files per directory listing**. If a directory contains more than 1,000 items, results are truncated. Check the `truncated` field - if `true`, the listing is incomplete.

When `truncated: true`, fall back to the **Trees API** for complete listings (see [TreeClient](./tree.md)):

```typescript
const result = await client.repos.ls('owner/repo', 'large-directory');

if (result.ok && result.value.truncated) {
  // Use Trees API instead for complete listing
  const treeResult = await client.tree.getTree('owner/repo', { branch: 'main' });
  // Filter tree results for the desired directory path
}
```

## Reading Files

```typescript
const result = await client.repos.read(
  'owner/repo',
  'src/index.ts',
  'src/types.ts'
);

if (result.ok) {
  result.value.files.forEach(file => {
    console.log(`--- ${file.path} ---`);
    console.log(file.content);
  });
}
```

**Response type:**

```typescript
interface FileContentsResult {
  repo: string;
  files: Array<{
    path: string;
    /** Raw file content */
    content: string;
    sha: string;
    sourceUrl: string;
    /** File size in bytes - use to check limits before processing */
    size: number;
  }>;
}
```

### File Size Limits

The GitHub Contents API enforces file size limits:

| File Size | Support | Handling |
|-----------|---------|----------|
| Under 1 MB | Full support | Direct download via Contents API |
| 1 MB - 100 MB | Partial support | Use `Accept: application/vnd.github.raw+json` header for raw content |
| Over 100 MB | **Not supported** | Returns `416 Range Not Satisfiable` |

**Large file handling:** Check the `size` field on each file before processing. For files approaching 1 MB:

```typescript
if (file.size > 1_000_000) {
  // Consider streaming or alternative handling
  console.log(`File ${file.path} is ${file.size} bytes - large file detected`);
}
```

Files over 100 MB cannot be retrieved via this API and require alternative approaches (e.g., Git blobs API with range requests).

## Repository Metadata

```typescript
const result = await client.repos.getMetadata('facebook/react');

if (result.ok) {
  const { name, owner, description, defaultBranch, stargazerCount } = result.value;
}
```

**Note:** The GitHub API returns field names in `snake_case` (e.g., `stargazers_count`, `default_branch`). The SDK normalizes these to `camelCase` (`stargazerCount`, `defaultBranch`) in the response.

## Working with Multiple Repositories

Each client instance is configured for one GitHub instance (github.com or a GitHub Enterprise deployment). To work with multiple repositories:

```typescript
const client = createClient({ token: process.env.GITHUB_TOKEN });

// Use full owner/repo paths for all operations
const [reactResult, nextResult] = await Promise.all([
  client.repos.ls('facebook/react', 'packages/react'),
  client.repos.ls('vercel/next.js', 'packages/next'),
]);
```

## Standalone Function Usage

For more granular control, you can use the standalone functions directly:

```typescript
import { reposLs, createContext } from '@nesalia/repofetch-sdk';

const ctx = createContext({ token: process.env.GITHUB_TOKEN });

// Direct function call
const result = await reposLs(ctx, 'owner/repo', 'src/lib');
```

## Field Name Normalization

The GitHub API returns JSON with `snake_case` field names, but the SDK converts these to `camelCase` for consistency with TypeScript conventions:

| API Response (`snake_case`) | SDK Response (`camelCase`) |
|---------------------------|---------------------------|
| `stargazers_count` | `stargazerCount` |
| `default_branch` | `defaultBranch` |
| `download_url` | `downloadUrl` |
| `content_url` | `contentUrl` |
