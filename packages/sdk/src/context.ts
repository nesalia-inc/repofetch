/**
 * Context creation module for the GitHub SDK.
 * 
 * Provides factory functions for creating the GitHub context object
 * that is passed to all SDK operations.
 */

import type { ClientConfig, GitHubContext, ResolvedConfig, GitHubClient } from './types.js';
import type { RepositoryContentsResult, FileContentsResult, RepositoryMetadata } from './types.js';
import type { SearchResult, SearchOptions } from './types.js';
import type { TreeResult, TreeOptions } from './types.js';
import type { AuthStatus } from './types.js';
import type { ReposError, SearchError, AuthError } from './errors.js';

import { reposLs, reposRead, reposGetMetadata } from './modules/repos.js';
import { searchSearch } from './modules/search.js';
import { treeGetTree } from './modules/tree.js';
import { authGetStatus } from './modules/auth.js';
import { getToken } from './internal/keychain.js';

/**
 * Default configuration values.
 */
const DEFAULT_BASE_URL = 'https://api.github.com';

/**
 * Environment variable name for GitHub token.
 */
const GITHUB_TOKEN_ENV = 'GITHUB_TOKEN';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
declare const process: { env: { [key: string]: any } } | undefined;

/**
 * Get environment variable value safely.
 */
function getEnv(name: string): string | null {
  try {
    if (typeof process !== 'undefined' && process !== null && process.env) {
      return process.env[name] ?? null;
    }
  } catch {
    // Ignore errors
  }
  return null;
}

/**
 * Creates a resolved configuration from client config.
 * 
 * Config resolution order (first defined wins):
 * 1. Explicit config argument
 * 2. GITHUB_TOKEN environment variable
 * 3. Keychain token (via keytar)
 */
export async function resolveConfig(config: ClientConfig = {}): Promise<ResolvedConfig> {
  const token = config.token !== undefined 
    ? config.token 
    : (getEnv(GITHUB_TOKEN_ENV) ?? null);

  // If no token found, try to get from keychain
  const keychainToken = token === null ? await getToken() : null;

  return {
    token: token ?? keychainToken,
    baseUrl: config.baseUrl ?? DEFAULT_BASE_URL,
    fetch: config.fetch ?? globalThis.fetch,
  };
}

/**
 * Creates a GitHub context object from configuration.
 * 
 * The context is the primary dependency injection mechanism for the SDK.
 */
export async function createContext(config: ClientConfig = {}): Promise<GitHubContext> {
  return {
    config: await resolveConfig(config),
  };
}

/**
 * Creates a GitHub client from configuration.
 */
export async function createClient(config: ClientConfig = {}): Promise<GitHubClient> {
  const ctx = await createContext(config);

  return {
    repos: {
      ls: (repo: string, path?: string) => reposLs(ctx, repo, path),
      read: (repo: string, ...paths: string[]) => reposRead(ctx, repo, paths),
      getMetadata: (repo: string) => reposGetMetadata(ctx, repo),
    },
    search: {
      search: (query: string, opts?: SearchOptions) => searchSearch(ctx, query, opts),
    },
    tree: {
      getTree: (repo: string, opts?: TreeOptions) => treeGetTree(ctx, repo, opts),
    },
    auth: {
      getStatus: () => authGetStatus(ctx),
    },
  };
}
