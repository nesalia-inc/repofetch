# Feature: Read File Contents (`repos.read`)

Reads the contents of one or more files from a GitHub repository.

## Command Line Usage

```bash
repofetch read <owner/repo> <path1> [path2] [path3...]
```

## SDK Usage

```typescript
import { createClient } from '@nesalia/repofetch-sdk';

const client = await createClient({ token: process.env.GITHUB_TOKEN });
const result = await client.repos.read('owner/repo', 'README.md', 'package.json');

if (result.ok) {
  for (const file of result.value.files) {
    console.log(`File: ${file.path}`);
    console.log(`Size: ${file.size} bytes`);
    console.log(`Content:\n${file.content}`);
  }
}
```

## Return Type

```typescript
interface FileContentsResult {
  repo: string;
  files: FileContent[];
}

interface FileContent {
  path: string;           // File path in repository
  content: string;        // Decoded file content (base64)
  sha: string;            // Git blob SHA
  downloadUrl: string;    // Direct download URL
  size: number;           // File size in bytes
}
```

## GitHub API Endpoint

```
GET /repos/{owner}/{repo}/contents/{path}
```

Files are fetched in parallel for multiple paths. The GitHub API returns base64-encoded content which is automatically decoded.

## Error Handling

- Returns first error encountered (does not support partial success)
- If any file fails, the entire operation fails
- Returns `NotFoundError` if a file does not exist
- Returns `RateLimitError` if rate limited

## Use Cases

- Read source code files
- Fetch configuration files (package.json, tsconfig.json, etc.)
- Get documentation files
- Extract specific files without cloning entire repository

## Limitations

- Maximum file size from GitHub API is ~1MB
- Binary files are base64-encoded and returned as-is
- For large files, use GitHub's raw content endpoint directly

## Notes

- All paths are normalized (leading `/` is stripped)
- File content is automatically base64-decoded
- The `downloadUrl` can be used for unauthenticated access to public files
