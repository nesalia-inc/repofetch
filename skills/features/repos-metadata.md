# Feature: Repository Metadata (`repos.getMetadata`)

Retrieves metadata about a GitHub repository.

## Command Line Usage

Currently only available via SDK (no direct CLI command):

```typescript
import { createClient } from '@nesalia/repofetch-sdk';

const client = await createClient({ token: process.env.GITHUB_TOKEN });
const result = await client.repos.getMetadata('owner/repo');

if (result.ok) {
  const meta = result.value;
  console.log(`Repository: ${meta.owner}/${meta.name}`);
  console.log(`Description: ${meta.description}`);
  console.log(`Stars: ${meta.stargazerCount}`);
  console.log(`Forks: ${meta.forkCount}`);
  console.log(`Language: ${meta.language}`);
  console.log(`Private: ${meta.isPrivate}`);
  console.log(`Default branch: ${meta.defaultBranch}`);
}
```

## Return Type

```typescript
interface RepositoryMetadata {
  name: string;           // Repository name
  owner: string;          // Repository owner login
  description: string | null;
  defaultBranch: string;  // Usually "main" or "master"
  stargazerCount: number;
  forkCount: number;
  language: string | null;
  isPrivate: boolean;
  url: string;           // GitHub URL to the repository
}
```

## GitHub API Endpoint

```
GET /repos/{owner}/{repo}
```

## Use Cases

- Check if a repository exists
- Get repository statistics (stars, forks)
- Determine the default branch name for subsequent operations
- Check if a repository is private before attempting access
- Get repository description for display purposes

## Error Handling

- Returns `NotFoundError` if repository does not exist
- Returns `AuthenticationError` if accessing a private repository without credentials
- Returns `RateLimitError` if rate limited

## Notes

- This is the most lightweight endpoint for checking repository existence
- The `url` field provides the direct GitHub web UI link
- `language` is null for repositories with no detected language
