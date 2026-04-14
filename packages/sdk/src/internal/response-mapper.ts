/**
 * Response mapping module for the GitHub SDK.
 * 
 * Maps raw GitHub API responses to SDK types, handling:
 * - snake_case to camelCase conversion
 * - URL field normalization
 * - List vs single item responses
 */

import type {
  GitHubContentsEntry,
  GitHubContentsResponse,
  GitHubRepoResponse,
  GitHubRateLimitResponse,
  GitHubUserResponse,
  GitHubTreeResponse,
  GitHubTreeEntry,
  RepositoryContentsResult,
  FileItem,
  DirectoryItem,
  RepositoryMetadata,
  RateLimitStatus,
  AuthStatus,
  TreeResult,
  TreeNode,
  FileContent,
} from '../types.js';

/**
 * Maps a GitHub contents entry to a file item.
 */
function mapFileItem(entry: GitHubContentsEntry): FileItem {
  return {
    name: entry.name,
    sha: entry.sha,
    sourceUrl: entry.html_url,
    type: 'file',
    size: entry.size ?? 0,
  };
}

/**
 * Maps a GitHub contents entry to a directory item.
 */
function mapDirectoryItem(entry: GitHubContentsEntry): DirectoryItem {
  return {
    name: entry.name,
    sha: entry.sha,
    sourceUrl: entry.html_url,
    type: 'dir',
  };
}

/**
 * Maps a GitHub contents response to SDK RepositoryContentsResult.
 * 
 * Handles both single file responses and directory listings (arrays).
 */
export function mapContentsResponse(
  repo: string,
  path: string,
  response: GitHubContentsResponse,
  truncated: boolean = false
): RepositoryContentsResult {
  // If response is an array, it's a directory listing
  if (Array.isArray(response)) {
    const items = response.map((entry) => {
      if (entry.type === 'dir') {
        return mapDirectoryItem(entry);
      }
      return mapFileItem(entry);
    });

    return {
      repo,
      path,
      truncated,
      items,
    };
  }

  // Single file response
  return {
    repo,
    path,
    truncated: false,
    items: [mapFileItem(response)],
  };
}

/**
 * Maps a GitHub file content response to SDK FileContent.
 */
export function mapFileContent(
  entry: GitHubContentsEntry
): FileContent {
  // Decode base64 content if present
  let content = '';
  if (entry.content) {
    // Remove newlines from base64 string and decode
    const base64Content = entry.content.replace(/\n/g, '');
    try {
      content = atob(base64Content);
    } catch {
      content = '';
    }
  }

  return {
    path: entry.path,
    content,
    sha: entry.sha,
    downloadUrl: entry.download_url ?? entry.url,
    size: entry.size ?? 0,
  };
}

/**
 * Maps a GitHub repository response to SDK RepositoryMetadata.
 */
export function mapRepoResponse(response: GitHubRepoResponse): RepositoryMetadata {
  return {
    name: response.name,
    owner: response.owner.login,
    description: response.description,
    defaultBranch: response.default_branch,
    stargazerCount: response.stargazers_count,
    forkCount: response.forks_count,
    language: response.language,
    isPrivate: response.private,
    url: response.html_url,
  };
}

/**
 * Maps a GitHub rate limit response to SDK RateLimitStatus.
 */
export function mapRateLimitResponse(response: GitHubRateLimitResponse): RateLimitStatus {
  return {
    core: response.resources.core,
    search: response.resources.search,
    code_search: response.resources.code_search ?? {
      limit: 0,
      remaining: 0,
      reset: 0,
    },
    graphql: response.resources.graphql ?? {
      limit: 0,
      remaining: 0,
      reset: 0,
    },
  };
}

/**
 * Maps GitHub user and rate limit responses to SDK AuthStatus.
 */
export function mapAuthStatus(
  user: GitHubUserResponse | null,
  rateLimit: GitHubRateLimitResponse,
  authenticated: boolean
): AuthStatus {
  return {
    authenticated,
    user: user?.login ?? null,
    rateLimits: mapRateLimitResponse(rateLimit),
  };
}

/**
 * Builds a hierarchical tree from a flat GitHub tree response.
 */
export function buildTreeFromFlatList(
  entries: GitHubTreeEntry[],
  maxDepth?: number
): { tree: TreeNode; truncated: boolean } {
  const root: TreeNode = {};

  for (const entry of entries) {
    const parts = entry.path.split('/');
    let current = root;

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (part === undefined) continue;
      const isLast = i === parts.length - 1;
      const isDir = entry.type === 'tree';

      if (isLast) {
        // At the final component - set to 'file' or node based on type
        if (isDir) {
          // Create empty directory node
          current[part] = {};
        } else {
          current[part] = 'file';
        }
      } else {
        // Not the final component - ensure path exists
        if (current[part] === undefined) {
          current[part] = {};
        }
        // Continue down the tree
        current = current[part] as TreeNode;
      }
    }
  }

  // Apply depth limiting if specified
  if (maxDepth !== undefined && maxDepth >= 0) {
    const limitDepth = (node: TreeNode, depth: number): TreeNode => {
      if (depth >= maxDepth) {
        // At max depth, convert all subtrees to 'file'
        const result: TreeNode = {};
        for (const key of Object.keys(node)) {
          result[key] = 'file';
        }
        return result;
      }

      const result: TreeNode = {};
      for (const [key, value] of Object.entries(node)) {
        if (value === 'file') {
          result[key] = 'file';
        } else {
          result[key] = limitDepth(value as TreeNode, depth + 1);
        }
      }
      return result;
    };

    return { tree: limitDepth(root, 0), truncated: false };
  }

  return { tree: root, truncated: false };
}

/**
 * Maps a GitHub tree response to SDK TreeResult.
 */
export function mapTreeResponse(
  repo: string,
  response: GitHubTreeResponse
): TreeResult {
  const { tree, truncated } = buildTreeFromFlatList(response.tree);

  return {
    repo,
    resolved: response.sha,
    tree,
    truncated: response.truncated || truncated,
  };
}
