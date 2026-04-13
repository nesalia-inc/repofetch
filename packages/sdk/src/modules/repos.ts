/**
 * Repository operations module for the GitHub SDK.
 */

import type { GitHubContext, RepositoryContentsResult, FileContentsResult, RepositoryMetadata } from '../types.js';
import type { GitHubContentsResponse, GitHubRepoResponse } from '../types.js';
import type { Result } from '../errors.js';
import { SdkError, ReposError } from '../errors.js';
import { request } from '../internal/fetch-transport.js';
import { mapContentsResponse, mapFileContent, mapRepoResponse } from '../internal/response-mapper.js';

function cleanPath(path: string): string {
  return path.startsWith("/") ? path.slice(1) : path;
}

export async function reposLs(
  ctx: GitHubContext,
  repo: string,
  path?: string
): Promise<Result<RepositoryContentsResult, SdkError>> {
  try {
    const clean = path ? cleanPath(path) : "";
    const endpoint = "/repos/" + repo + "/contents/" + clean;

    const response = await request<GitHubContentsResponse>(ctx, endpoint);
    const result = mapContentsResponse(repo, path ?? "", response);

    return { ok: true, value: result };
  } catch (error) {
    if (error instanceof SdkError) {
      return { ok: false, error };
    }
    return {
      ok: false,
      error: new ReposError(
        error instanceof Error ? error.message : "Unknown error occurred",
        null,
        repo
      ),
    };
  }
}

export async function reposRead(
  ctx: GitHubContext,
  repo: string,
  paths: string[]
): Promise<Result<FileContentsResult, SdkError>> {
  if (paths.length === 0) {
    return {
      ok: false,
      error: new ReposError("No paths provided", null, repo),
    };
  }

  try {
    const responses = await Promise.all(
      paths.map(async (filePath) => {
        const endpoint = "/repos/" + repo + "/contents/" + cleanPath(filePath);
        return request<GitHubContentsResponse>(ctx, endpoint);
      })
    );

    const files = responses.map((response) => {
      const entry = Array.isArray(response) ? response[0] : response;
      return mapFileContent(entry, repo);
    });

    return {
      ok: true,
      value: {
        repo,
        files,
      },
    };
  } catch (error) {
    if (error instanceof SdkError) {
      return { ok: false, error };
    }
    return {
      ok: false,
      error: new ReposError(
        error instanceof Error ? error.message : "Unknown error occurred",
        null,
        repo
      ),
    };
  }
}

export async function reposGetMetadata(
  ctx: GitHubContext,
  repo: string
): Promise<Result<RepositoryMetadata, SdkError>> {
  try {
    const endpoint = "/repos/" + repo;
    const response = await request<GitHubRepoResponse>(ctx, endpoint);
    const metadata = mapRepoResponse(response);

    return { ok: true, value: metadata };
  } catch (error) {
    if (error instanceof SdkError) {
      return { ok: false, error };
    }
    return {
      ok: false,
      error: new ReposError(
        error instanceof Error ? error.message : "Unknown error occurred",
        null,
        repo
      ),
    };
  }
}
