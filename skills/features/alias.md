# Feature: Repository Aliases

Creates shortcuts for frequently accessed repositories.

## Command Line Usage

```bash
# Create an alias
repofetch alias set <name> <owner/repo>

# List all aliases
repofetch alias list

# Remove an alias
repofetch alias rm <name>
```

## How It Works

Aliases are stored in `~/.config/repofetch/aliases.json`:

```json
{
  "react": "facebook/react",
  "nextjs": "vercel/next.js",
  "sdk": "nesalia/repofetch-sdk"
}
```

## Usage with Commands

Once set, use the alias instead of the full `owner/repo`:

```bash
# Instead of:
repofetch ls facebook/react

# Use:
repofetch ls react
```

The CLI automatically resolves aliases before making API calls:

```typescript
function resolveAlias(repo: string): string {
  if (repo.includes('/')) return repo;  // Already full path
  const aliases = loadAliases();
  return aliases[repo] || repo;          // Resolve or return as-is
}
```

## Security Notes

- Aliases file is stored with owner-only permissions (0o700)
- Created in `~/.config/repofetch/` directory
- Aliases are simple string substitutions, no code execution

## Use Cases

- Shorten frequently used repository references
- Create memorable names for complex repository paths
- Quick access to organization repositories
- Simplify scripts that reference multiple repos

## Verification

When creating an alias, the CLI verifies the repository exists:

```typescript
const result = await testClient.repos.ls(repo);
if (!result.ok) {
  console.error("Error: Could not verify repository");
  process.exit(1);
}
```

This prevents creating aliases for non-existent repositories.

## Notes

- Alias names cannot contain `/` (to distinguish from full paths)
- If an alias is not found, the input is passed through unchanged
- Aliases are personal to each user (stored in home directory)
- No server sync - aliases are local only
