/**
 * Search operations module for the GitHub SDK.
 * 
 * Provides functions for searching code within repositories.
 * Note: Search operations require authentication with a GitHub token.
 */

import type { GitHubContext, SearchResult, SearchOptions, SearchMatch } from '../types.js';
import type { Result } from '../errors.js';
import { SearchError, AuthenticationError, SdkError } from '../errors.js';
import { request } from '../internal/fetch-transport.js';

interface GitHubSearchResponse {
  total_count: number;
  incomplete_results: boolean;
  items: Array<{
    path: string;
    sha: string;
    repository: {
      full_name: string;
    };
    html_url: string;
    text_matches?: Array<{
      fragment: string;
      matches: Array<{ indices: [number, number] }>;
    }>;
  }>;
}

/**
 * Search for code within repositories.
 * 
 * Uses the GitHub Search API: GET /search/code
 * 
 * Note: Search REQUIRES a GitHub token. Operations without a token will return
 * AuthenticationError immediately without making an API request.
 * 
 * @param ctx - The GitHub context
 * @param query - Search query string
 * @param opts - Optional search parameters
 * @returns Result containing search results or error
 */
export async function searchSearch(
  ctx: GitHubContext,
  query: string,
  opts?: SearchOptions
): Promise<Result<SearchResult, SearchError>> {
  // Search requires authentication
  if (!ctx.config.token) {
    return {
      ok: false,
      error: new AuthenticationError(
        'Search requires a GitHub token. Provide one via config or GITHUB_TOKEN env var.'
      ),
    };
  }

  try {
    // Build search query with qualifiers
    let searchQuery = query;
    if (opts?.repo) {
      searchQuery += ` repo:${opts.repo}`;
    }
    if (opts?.extensions && opts.extensions.length > 0) {
      searchQuery += ' ' + opts.extensions.map(e => `extension:${e}`).join(' ');
    }

    // Build URL with query parameters
    const params = new URLSearchParams({
      q: searchQuery,
      per_page: String(opts?.limit ?? 100),
    });

    const endpoint = `/search/code?${params.toString()}`;
    const response = await request<GitHubSearchResponse>(ctx, endpoint);

    // Map response to SDK types
    const matches: SearchMatch[] = response.items.map((item) => {
      // Get fragment from text_matches or use a placeholder
      let fragment = '';
      if (item.text_matches && item.text_matches.length > 0) {
        fragment = item.text_matches[0].fragment;
      }

      return {
        path: item.path,
        line: 1, // GitHub search doesn't provide line numbers in the code search API
        fragment,
        sourceUrl: item.html_url,
      };
    });

    return {
      ok: true,
      value: {
        query,
        totalMatches: response.total_count,
        incomplete: response.incomplete_results,
        matches,
      },
    };
  } catch (error) {
    if (error instanceof SearchError || error instanceof AuthenticationError) {
      return { ok: false, error };
    }
    // For other errors (like NotFoundError from fetch-transport), preserve statusCode
    const statusCode = error instanceof SdkError ? error.statusCode : null;
    return {
      ok: false,
      error: new SearchError(
        error instanceof Error ? error.message : 'Unknown error occurred',
        statusCode
      ),
    };
  }
}
