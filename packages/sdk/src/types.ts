/**
 * Type definitions for the GitHub SDK.
 */

import type { Result } from '@deessejs/fp';
import type { SdkError } from './sdk-errors.js';

export interface ClientConfig {
  token?: string | null;
  baseUrl?: string;
  fetch?: typeof fetch;
}

export interface ResolvedConfig {
  token: string | null;
  baseUrl: string;
  fetch: typeof fetch;
}

export interface GitHubContext {
  config: ResolvedConfig;
}

export interface ReposModule {
  ls: (repo: string, path?: string) => Promise<Result<RepositoryContentsResult, SdkError>>;
  read: (repo: string, ...paths: string[]) => Promise<Result<FileContentsResult, SdkError>>;
  getMetadata: (repo: string) => Promise<Result<RepositoryMetadata, SdkError>>;
}

export interface SearchModule {
  search: (query: string, opts?: SearchOptions) => Promise<Result<SearchResult, SdkError>>;
}

export interface TreeModule {
  getTree: (repo: string, opts?: TreeOptions) => Promise<Result<TreeResult, SdkError>>;
}

export interface AuthModule {
  getStatus: () => Promise<Result<AuthStatus, SdkError>>;
}

export interface GitHubClient {
  repos: ReposModule;
  search: SearchModule;
  tree: TreeModule;
  auth: AuthModule;
}

export interface RepositoryContentsResult {
  repo: string;
  path: string;
  truncated: boolean;
  items: RepositoryItem[];
}

export interface RepositoryItemBase {
  name: string;
  sha?: string;
  sourceUrl: string;
}

export interface FileItem extends RepositoryItemBase {
  type: 'file';
  size: number;
}

export interface DirectoryItem extends RepositoryItemBase {
  type: 'dir';
}

export type RepositoryItem = FileItem | DirectoryItem;

export interface FileContentsResult {
  repo: string;
  files: FileContent[];
}

export interface FileContent {
  path: string;
  content: string;
  sha: string;
  downloadUrl: string;
  size: number;
}

export interface RepositoryMetadata {
  name: string;
  owner: string;
  description: string | null;
  defaultBranch: string;
  stargazerCount: number;
  forkCount: number;
  language: string | null;
  isPrivate: boolean;
  url: string;
}

export interface SearchOptions {
  repo?: string;
  extensions?: string[];
  limit?: number;
}

export interface SearchResult {
  query: string;
  totalMatches: number;
  incomplete: boolean;
  matches: SearchMatch[];
}

export interface SearchMatch {
  path: string;
  line: number | null;
  fragment: string;
  sourceUrl: string;
}

export interface TreeOptions {
  branch?: string;
  depth?: number;
}

export interface TreeResult {
  repo: string;
  resolved: string;
  tree: TreeNode;
  truncated: boolean;
}

export interface TreeNode {
  [name: string]: 'file' | TreeNode;
}

export interface AuthStatus {
  authenticated: boolean;
  user: string | null;
  rateLimits: RateLimitStatus;
}

export interface RateLimitStatus {
  core: RateLimitInfo;
  search: RateLimitInfo;
  code_search: RateLimitInfo;
  graphql: RateLimitInfo;
}

export interface RateLimitInfo {
  limit: number;
  remaining: number;
  reset: number;
}

export interface GitHubContentsEntry {
  name: string;
  path: string;
  sha: string;
  size?: number;
  type: 'file' | 'dir' | 'symlink' | 'submodule';
  content?: string;
  download_url: string;
  url: string;
  git_url: string | null;
  html_url: string;
}

export type GitHubContentsResponse = GitHubContentsEntry | GitHubContentsEntry[];

export interface GitHubRepoResponse {
  name: string;
  full_name: string;
  owner: { login: string };
  description: string | null;
  default_branch: string;
  stargazers_count: number;
  forks_count: number;
  language: string | null;
  private: boolean;
  html_url: string;
}

export interface GitHubRateLimitResponse {
  resources: {
    core: { limit: number; remaining: number; reset: number; used: number };
    search: { limit: number; remaining: number; reset: number; used: number };
    code_search?: { limit: number; remaining: number; reset: number; used: number };
    graphql?: { limit: number; remaining: number; reset: number; used: number };
  };
}

export interface GitHubUserResponse {
  login: string;
  id: number;
  avatar_url: string;
  html_url: string;
}

export interface GitHubTreeResponse {
  sha: string;
  url: string;
  truncated: boolean;
  tree: GitHubTreeEntry[];
}

export interface GitHubTreeEntry {
  path: string;
  mode: string;
  type: 'blob' | 'tree' | 'commit';
  sha: string;
  size?: number;
  url: string;
}

export type { Result } from '@deessejs/fp';
