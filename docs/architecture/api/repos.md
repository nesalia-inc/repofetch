# Repository Contents API

## Overview

The Repository Contents API provides endpoints to retrieve, create, update, and delete file contents in a repository. It is the primary API for fetching file and directory listings.

## Get Contents

**Endpoint**: `GET /repos/{owner}/{repo}/contents/{path}`

Retrieves the contents of a file or directory at the specified path.

### Parameters

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `owner` | string | Yes | Repository owner (user or organization) |
| `repo` | string | Yes | Repository name (without .git) |
| `path` | string | Yes | Path to file or directory |
| `ref` | string | No | Branch, tag, or commit SHA (defaults to repository default branch) |

### Response for File

```json
{
  "name": "README.md",
  "path": "README.md",
  "sha": "3c7c69c45e4f6f7...",
  "size": 42,
  "url": "https://api.github.com/repos/owner/repo/contents/README.md",
  "html_url": "https://github.com/owner/repo/blob/main/README.md",
  "git_url": "https://api.github.com/repos/owner/repo/git/blobs/3c7c69c45e4f6f7...",
  "download_url": "https://raw.githubusercontent.com/owner/repo/main/README.md",
  "type": "file",
  "content": "base64-encoded-content...",
  "encoding": "base64",
  "_links": {
    "self": "https://api.github.com/repos/owner/repo/contents/README.md",
    "git": "https://api.github.com/repos/owner/repo/git/blobs/...",
    "html": "https://github.com/owner/repo/blob/main/README.md"
  }
}
```

### Response for Directory

```json
[
  {
    "name": "src",
    "path": "src",
    "sha": "7c7c69c45e4f6f7...",
    "size": 0,
    "url": "https://api.github.com/repos/owner/repo/contents/src",
    "html_url": "https://github.com/owner/repo/tree/main/src",
    "git_url": "https://api.github.com/repos/owner/repo/git/trees/7c7c69c45e4f6f7...",
    "download_url": null,
    "type": "dir",
    "_links": {
      "self": "https://api.github.com/repos/owner/repo/contents/src",
      "git": "https://api.github.com/repos/owner/repo/git/trees/...",
      "html": "https://github.com/owner/repo/tree/main/src"
    }
  }
]
```

### Response for Symlink

```json
{
  "name": "link",
  "path": "link",
  "sha": "...",
  "type": "symlink",
  "target": "target/path"
}
```

### Response for Submodule

```json
{
  "name": "submodule",
  "path": "submodule",
  "sha": "...",
  "type": "submodule",
  "submodule_git_url": "https://github.com/owner/other-repo.git"
}
```

## Media Types

The `Accept` header determines response format:

| Accept Header | Description |
|---------------|-------------|
| `application/vnd.github.raw+json` | Raw file contents (decoded) |
| `application/vnd.github+json` | JSON with Base64-encoded content |
| `application/vnd.github.html+json` | HTML rendering |

## Size Limitations

| File Size | Support |
|-----------|---------|
| Under 1 MB | Full support |
| 1 MB - 100 MB | Raw or object media types only |
| Over 100 MB | Not supported |

**Important**: Download URLs expire and are meant to be used only once.

## Directory Limitations

- Maximum 1,000 files per directory listing
- Directories exceeding this limit require using the Git Trees API

## Create or Update File

**Endpoint**: `PUT /repos/{owner}/{repo}/contents/{path}`

### Parameters

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `owner` | string | Yes | Repository owner |
| `repo` | string | Yes | Repository name |
| `path` | string | Yes | Path where to create/update file |
| `message` | string | Yes | Commit message |
| `content` | string | Yes | Base64-encoded file content |
| `sha` | string | Yes (update only) | SHA of file being replaced |
| `branch` | string | No | Branch to commit to |
| `committer` | object | No | Committer name and email |
| `author` | object | No | Author name and email |

### Request Body

```json
{
  "message": "Add new feature",
  "content": "base64-encoded-content...",
  "sha": "abc123...",
  "branch": "main"
}
```

### Response

Returns the created or updated file object with commit information.

## Delete File

**Endpoint**: `DELETE /repos/{owner}/{repo}/contents/{path}`

### Parameters

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `owner` | string | Yes | Repository owner |
| `repo` | string | Yes | Repository name |
| `path` | string | Yes | Path to file to delete |
| `message` | string | Yes | Commit message |
| `sha` | string | Yes | SHA of file to delete |
| `branch` | string | No | Branch to delete from |

## Get Repository README

**Endpoint**: `GET /repos/{owner}/{repo}/readme`

Special endpoint to retrieve the repository README file. Same response structure as file contents.

### Parameters

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `owner` | string | Yes | Repository owner |
| `repo` | string | Yes | Repository name |
| `ref` | string | No | Branch or commit SHA |

---

## For Repofetch

The Contents API is the primary API for repofetch:

1. **Fetching Repository Metadata**: Start with `GET /repos/{owner}/{repo}` for basic repo info, then use contents API for file listing
2. **Fetching Directory Contents**: Use `GET /repos/{owner}/{repo}/contents/{path}` with path="" or path="/" to list root directory
3. **Fetching File Contents**: The same endpoint returns Base64-encoded file content
4. **Handling Large Directories**: If a directory exceeds 1,000 files, switch to the Git Trees API
5. **Download URLs**: Use download_url for quick file access but note they expire

### Example: Fetching Root Directory

```bash
curl -L -H "Authorization: Bearer <token>" \
  "https://api.github.com/repos/owner/repo/contents/"
```

### Example: Fetching Specific File

```bash
curl -L -H "Authorization: Bearer <token>" \
  -H "Accept: application/vnd.github.raw+json" \
  "https://api.github.com/repos/owner/repo/contents/README.md"
```

### Handling 403 Errors

If you receive a 403 Forbidden when fetching private repository contents:
1. Verify your token has appropriate permissions
2. Check if the repository is accessible to your token
3. Consider rate limiting (5,000 requests/hour for authenticated)

### Performance Considerations

- Cache repository structure locally to avoid repeated API calls
- Use the If-None-Match header with file SHA for conditional requests
- Download URLs expire quickly - do not cache them for later use
