/**
 * Repository operations module for the GitHub SDK.
 */

import type { GitHubContext, RepositoryContentsResult, FileContentsResult, RepositoryMetadata } from '../types.js';
import type { GitHubContentsResponse, GitHubRepoResponse } from '../types.js';
import type { Result } from '@deessejs/fp';
import type { SdkError } from '../sdk-errors.js';
import { ok, err, isOk, isErr, mapResult } from '@deessejs/fp';
import { ReposError } from '../sdk-errors.js';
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
  const clean = path ? cleanPath(path) : "";
  const endpoint = clean ? "/repos/" + repo + "/contents/" + clean : "/repos/" + repo + "/contents";

  const result = await request<GitHubContentsResponse>(ctx, endpoint);

  return mapResult(result, (response) => mapContentsResponse(repo, path ?? "", response));
}

export async function reposRead(
  ctx: GitHubContext,
  repo: string,
  paths: string[]
): Promise<Result<FileContentsResult, SdkError>> {
  if (paths.length === 0) {
    return err(ReposError({ message: "No paths provided", statusCode: null, repo }));
  }

  const cleanedPaths = paths.map(cleanPath);
  const endpoints = cleanedPaths.map(filePath => "/repos/" + repo + "/contents/" + filePath);

  // Request all files
  const results = await Promise.all(
    endpoints.map(endpoint => request<GitHubContentsResponse>(ctx, endpoint))
  );

  // Check if any request failed
  // Note: This returns only the first error. A better approach would track
  // partial success and aggregate errors, but that requires a breaking change
  // to the return type.
  for (const result of results) {
    if (isErr(result)) {
      return result;
    }
  }

  // All requests succeeded - extract the file contents
  const fileResults = results
    .filter(isOk)
    .map((result, index) => {
      const response = result.value;
      if (Array.isArray(response)) {
        if (response.length === 0) {
          return err(ReposError({
            message: "Empty contents response for path",
            statusCode: null,
            repo,
            path: cleanedPaths[index]
          }));
        }
        return ok(mapFileContent(response[0]));
      }
      return ok(mapFileContent(response));
    });

  for (const fileResult of fileResults) {
    if (isErr(fileResult)) {
      return fileResult;
    }
  }

  const files = fileResults.filter(isOk).map((result) => result.value);

  return ok({ repo, files });
}

export async function reposGetMetadata(
  ctx: GitHubContext,
  repo: string
): Promise<Result<RepositoryMetadata, SdkError>> {
  const endpoint = "/repos/" + repo;

  const result = await request<GitHubRepoResponse>(ctx, endpoint);

  return mapResult(result, mapRepoResponse);
}
