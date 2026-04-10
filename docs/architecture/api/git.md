# Git Database API

## Overview

The Git Database API provides low-level access to raw Git objects, allowing you to interact with the Git object model directly. This API is essential when the Contents API is insufficient, such as when dealing with large files or complex directory structures.

**Base URL**: `https://api.github.com/repos/{owner}/{repo}/git`

## Git Objects

Git stores content in four object types:

- **Blob**: File contents (binary large object)
- **Tree**: Directory structure (collection of blobs and trees)
- **Commit**: References a tree with metadata (author, message, parent)
- **Tag**: Annotated tag pointing to a commit

## Blobs API

Blobs store the raw contents of files.

### Create a Blob

**Endpoint**: `POST /repos/{owner}/{repo}/git/blobs`

### Parameters

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `owner` | string | Yes | Repository owner |
| `repo` | string | Yes | Repository name |
| `content` | string | Yes | File content |
| `encoding` | string | No | `utf-8` (default) or `base64` |

### Request Example

```json
{
  "content": "Hello, World!",
  "encoding": "utf-8"
}
```

### Response (201 Created)

```json
{
  "url": "https://api.github.com/repos/owner/repo/git/blobs/sha123...",
  "sha": "sha123..."
}
```

### Get a Blob

**Endpoint**: `GET /repos/{owner}/{repo}/git/blobs/{sha}`

### Parameters

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `owner` | string | Yes | Repository owner |
| `repo` | string | Yes | Repository name |
| `sha` | string | Yes | Blob SHA |
| `ref` | string | No | Branch or commit SHA |

### Response Format

```json
{
  "sha": "sha123...",
  "url": "https://api.github.com/repos/owner/repo/git/blobs/sha123...",
  "content": "SGVsbG8sIFdvcmxkIQ==",
  "encoding": "base64",
  "size": 13,
  "node_id": "..."
}
```

### Supported Media Types

| Accept Header | Description |
|---------------|-------------|
| `application/vnd.github.raw+json` | Raw decoded content |
| `application/vnd.github+json` | JSON with Base64-encoded content |

### Size Limit

Blobs up to 100 MB are supported.

## Trees API

Trees represent directory structures.

### Get a Tree

**Endpoint**: `GET /repos/{owner}/{repo}/git/trees/{tree_sha}`

### Parameters

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `owner` | string | Yes | Repository owner |
| `repo` | string | Yes | Repository name |
| `tree_sha` | string | Yes | Tree SHA or ref |
| `recursive` | integer | No | Set to 1 for recursive tree |

### Response Format

```json
{
  "sha": "sha123...",
  "url": "https://api.github.com/repos/owner/repo/git/trees/sha123...",
  "tree": [
    {
      "path": "README.md",
      "mode": "100644",
      "type": "blob",
      "sha": "blob_sha...",
      "size": 1024
    },
    {
      "path": "src",
      "mode": "040000",
      "type": "tree",
      "sha": "subtree_sha..."
    }
  ],
  "truncated": false
}
```

### Recursive Trees

Use `recursive=1` to fetch the entire tree structure:

```
GET /repos/{owner}/{repo}/git/trees/{sha}?recursive=1
```

**Important Limits**:
- Maximum 100,000 entries per tree
- Maximum 7 MB response size
- If `truncated` is `true`, the response exceeds these limits

### Handling Large Trees

When `truncated: true`, fetch sub-trees individually:

1. Fetch the root tree without recursive
2. Identify sub-trees (type: "tree")
3. Fetch each sub-tree recursively as needed

### File Modes

Git uses specific modes for different object types:

| Mode | Type | Description |
|------|------|-------------|
| `100644` | blob | Regular file |
| `100755` | blob | Executable file |
| `040000` | tree | Directory (subtree) |
| `160000` | commit | Submodule |
| `120000` | blob | Symlink |

### Create a Tree

**Endpoint**: `POST /repos/{owner}/{repo}/git/trees`

### Parameters

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `tree` | array | Yes | Array of tree objects |
| `base_tree` | string | No | SHA of existing tree to use as base |

### Tree Object Structure

```json
{
  "path": "path/to/file.txt",
  "mode": "100644",
  "type": "blob",
  "sha": "existing_blob_sha_or_null"
}
```

When creating a tree, you can either:
- Provide `sha` referencing an existing blob
- Provide `content` directly (GitHub creates the blob)

### Request Example

```json
{
  "tree": [
    {
      "path": "new-file.txt",
      "mode": "100644",
      "type": "blob",
      "content": "File content here"
    }
  ],
  "base_tree": "current_tree_sha"
}
```

### Response (201 Created)

```json
{
  "sha": "new_tree_sha...",
  "url": "https://api.github.com/repos/owner/repo/git/trees/new_tree_sha...",
  "tree": [...],
  "truncated": false
}
```

**Important**: When using `base_tree`, entries in the new tree overwrite matching paths in the base tree.

## Commits API

### Create a Commit

**Endpoint**: `POST /repos/{owner}/{repo}/git/commits`

### Parameters

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `message` | string | Yes | Commit message |
| `tree` | string | Yes | SHA of the tree |
| `parents` | array | Yes | Array of parent commit SHAs |
| `author` | object | No | Author details |
| `committer` | object | No | Committer details |

### Request Example

```json
{
  "message": "Add new feature",
  "tree": "tree_sha...",
  "parents": ["parent_commit_sha..."],
  "author": {
    "name": "Author Name",
    "email": "author@example.com",
    "date": "2024-01-01T00:00:00Z"
  }
}
```

### Response (201 Created)

```json
{
  "sha": "commit_sha...",
  "url": "https://api.github.com/repos/owner/repo/git/commits/commit_sha...",
  "message": "Add new feature",
  "author": {
    "name": "Author Name",
    "email": "author@example.com",
    "date": "2024-01-01T00:00:00Z"
  },
  "committer": {
    "name": "Author Name",
    "email": "author@example.com",
    "date": "2024-01-01T00:00:00Z"
  },
  "tree": {
    "sha": "tree_sha..."
  },
  "parents": [...]
}
```

## References API

References (branches and tags) point to commits.

### List References

**Endpoint**: `GET /repos/{owner}/{repo}/git/refs`

### Get a Reference

**Endpoint**: `GET /repos/{owner}/{repo}/git/refs/{ref}`

Example: `GET /repos/{owner}/{repo}/git/refs/heads/main`

### Response Format

```json
{
  "ref": "refs/heads/main",
  "object": {
    "type": "commit",
    "sha": "commit_sha..."
  },
  "url": "https://api.github.com/repos/owner/repo/git/refs/heads/main"
}
```

---

## For Repofetch

The Git Database API is valuable when the Contents API is insufficient:

### When to Use Git Database API

1. **Large Directories**: Directories exceeding 1,000 files
2. **Large Files**: Files between 1 MB and 100 MB
3. **Recursive Operations**: Need full directory tree structure
4. **File Verification**: Verify file content matches expected SHA

### Workflow: Fetching Full Repository Structure

```bash
# 1. Get the repository's default branch reference
curl -H "Authorization: Bearer <token>" \
  "https://api.github.com/repos/{owner}/{repo}/git/refs/heads/main"

# 2. Get the commit
curl -H "Authorization: Bearer <token>" \
  "https://api.github.com/repos/{owner}/{repo}/git/commits/{sha}"

# 3. Get the tree recursively
curl -H "Authorization: Bearer <token>" \
  "https://api.github.com/repos/{owner}/{repo}/git/trees/{sha}?recursive=1"
```

### Handling Large Trees

```javascript
async function getFullTree(owner, repo, treeSha) {
  let allEntries = [];
  let page = 1;

  while (true) {
    const response = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/git/trees/${treeSha}?recursive=1&page=${page}`,
      { headers: { 'Authorization': `Bearer ${token}` } }
    );
    const data = await response.json();

    allEntries.push(...data.tree.filter(t => t.type !== 'tree'));

    if (data.truncated) {
      // Handle by fetching sub-trees
      const subTrees = data.tree.filter(t => t.type === 'tree');
      for (const subTree of subTrees) {
        const subData = await getFullTree(owner, repo, subTree.sha);
        allEntries.push(...subData);
      }
    }

    if (!data.truncated) break;
    page++;
  }

  return allEntries;
}
```

### Blob Download for Large Files

```bash
# Get blob with raw content
curl -L -H "Authorization: Bearer <token>" \
  -H "Accept: application/vnd.github.raw+json" \
  "https://api.github.com/repos/{owner}/{repo}/git/blobs/{sha}"
```

### Performance Considerations

1. **Batch Requests**: Use tree recursion to minimize API calls
2. **Cache Tree Structure**: Store tree SHA and structure locally
3. **Handle Truncation**: Implement recursive fallback for large trees
4. **Monitor Rate Limits**: Trees and blobs count against secondary limits
