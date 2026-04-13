/**
 * Tree operations module for the GitHub SDK.
 * 
 * Provides functions for getting repository tree structures.
 * Useful for traversing repository contents beyond the 1,000 file limit
 * of the Contents API.
 */

import type { GitHubContext, TreeResult, TreeOptions } from '../types.js';
import type { GitHubTreeResponse } from '../types.js';
import type { Result } from '../errors.js';
import { ReposError } from '../errors.js';
import { request } from '../internal/fetch-transport.js';
import { mapTreeResponse } from '../internal/response-mapper.js';

/**
 * Get the tree structure of a repository.
 * 
 * Uses the GitHub Trees API: GET /repos/{owner}/{repo}/git/trees/{sha}
 * 
 * Note: The GitHub Trees API does not support a depth parameter.
 * The SDK handles depth limiting client-side by fetching the full tree
 * and building a depth-limited view.
 * 
 * @param ctx - The GitHub context
 * @param repo - Repository in owner/repo format
 * @param opts - Optional tree parameters (branch, depth)
 * @returns Result containing tree structure or error
 */
export async function treeGetTree(
  ctx: GitHubContext,
  repo: string,
  opts?: TreeOptions
): Promise<Result<TreeResult, ReposError>> {
  try {
    // Default to main branch if not specified
    const branch = opts?.branch ?? 'main';
    const endpoint = `/repos/${repo}/git/trees/${branch}?recursive=1`;

    const response = await request<GitHubTreeResponse>(ctx, endpoint);
    const result = mapTreeResponse(repo, response);

    // Apply depth limiting if specified
    if (opts?.depth !== undefined) {
      const limitDepth = (
        tree: Record<string, unknown>,
        depth: number,
        maxDepth: number
      ): Record<string, unknown> => {
        if (depth >= maxDepth) {
          // At max depth, convert all subtrees to 'file'
          const result: Record<string, unknown> = {};
          for (const [key, value] of Object.entries(tree)) {
            result[key] = value === 'file' ? 'file' : 'file';
          }
          return result;
        }

        const result: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(tree)) {
          if (value === 'file') {
            result[key] = 'file';
          } else if (typeof value === 'object' && value !== null) {
            result[key] = limitDepth(value as Record<string, unknown>, depth + 1, maxDepth);
          } else {
            result[key] = 'file';
          }
        }
        return result;
      };

      return {
        ok: true,
        value: {
          ...result,
          tree: limitDepth(result.tree as unknown as Record<string, unknown>, 0, opts.depth) as TreeResult['tree'],
        },
      };
    }

    return { ok: true, value: result };
  } catch (error) {
    if (error instanceof ReposError) {
      return { ok: false, error };
    }
    return {
      ok: false,
      error: new ReposError(
        error instanceof Error ? error.message : 'Unknown error occurred',
        null,
        repo
      ),
    };
  }
}
