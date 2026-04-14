/**
 * @nesalia/repofetch-sdk
 * 
 * Type-safe GitHub API client with functional error handling.
 * 
 * @example
 * import { createClient } from '@nesalia/repofetch-sdk';
 * 
 * const client = await createClient({
 *   token: process.env.GITHUB_TOKEN,
 * });
 * 
 * const result = await client.repos.ls('owner/repo', 'path');
 * if (result.ok) {
 *   console.log(result.value.items);
 * }
 */

// ---------------------------------------------------------------------------
// Core Exports
// ---------------------------------------------------------------------------

export { createClient, createContext, resolveConfig } from './context.js';
export type { ClientConfig, GitHubContext, GitHubClient } from './types.js';

// ---------------------------------------------------------------------------
// Module Exports
// ---------------------------------------------------------------------------

export { reposLs, reposRead, reposGetMetadata } from './modules/repos.js';
export type { ReposModule, RepositoryContentsResult, FileContentsResult, RepositoryMetadata } from './types.js';

export { searchSearch } from './modules/search.js';
export type { SearchModule, SearchResult, SearchOptions, SearchMatch } from './types.js';

export { treeGetTree } from './modules/tree.js';
export type { TreeModule, TreeResult, TreeOptions, TreeNode } from './types.js';

export { authGetStatus } from './modules/auth.js';
export type { AuthModule, AuthStatus, RateLimitStatus, RateLimitInfo } from './types.js';

// ---------------------------------------------------------------------------
// Keychain Exports
// ---------------------------------------------------------------------------

export { setToken, getToken, deleteToken } from './internal/keychain.js';

// ---------------------------------------------------------------------------
// Error Exports
// ---------------------------------------------------------------------------

export {
  NotFoundError,
  AuthenticationError,
  RateLimitError,
  AbuseRateLimitError,
  PermissionError,
  ReposError,
  SearchError,
  AuthError,
  ServerError,
} from './sdk-errors.js';

export type { SdkError } from './sdk-errors.js';
export { isNotFoundError, isRateLimitError, isAuthenticationError } from './sdk-errors.js';

export type { Result } from '@deessejs/fp';
