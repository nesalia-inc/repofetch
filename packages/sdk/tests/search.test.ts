import { describe, it, expect, vi } from 'vitest';
import { createContext } from '../src/context.js';
import { searchSearch } from '../src/modules/search.js';
import { SearchError, AuthenticationError, NotFoundError, RateLimitError, ServerError } from '../src/sdk-errors.js';

// Mock keytar to avoid OS keychain calls in tests
vi.mock('../src/internal/keychain.js', () => ({
  getToken: vi.fn().mockResolvedValue(null),
}));

// Helper type for SDK errors
type SdkError = {
  name: string;
  args: Record<string, unknown>;
};

function isSearchError(error: SdkError): boolean {
  return error.name === 'SearchError';
}

function isAuthenticationError(error: SdkError): boolean {
  return error.name === 'AuthenticationError';
}

function isNotFoundError(error: SdkError): boolean {
  return error.name === 'NotFoundError';
}

function isRateLimitError(error: SdkError): boolean {
  return error.name === 'RateLimitError';
}

function isServerError(error: SdkError): boolean {
  return error.name === 'ServerError';
}

describe('searchSearch', () => {
  it('returns search results on success', async () => {
    const mockFetch = async () => {
      return new Response(JSON.stringify({
        total_count: 2,
        incomplete_results: false,
        items: [
          {
            path: 'src/index.ts',
            sha: 'abc123',
            repository: { full_name: 'owner/repo' },
            html_url: 'https://github.com/owner/repo/blob/main/src/index.ts',
            text_matches: [{ fragment: 'const search = () => {}', matches: [{ indices: [[0, 5]] }] }],
          },
          {
            path: 'src/search.ts',
            sha: 'def456',
            repository: { full_name: 'owner/repo' },
            html_url: 'https://github.com/owner/repo/blob/main/src/search.ts',
            text_matches: [{ fragment: 'export function search()', matches: [{ indices: [[14, 20]] }] }],
          },
        ],
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    const ctx = await createContext({ fetch: mockFetch, token: 'ghp_test token' });
    const result = await searchSearch(ctx, 'search');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.totalMatches).toBe(2);
      expect(result.value.matches).toHaveLength(2);
      expect(result.value.matches[0].path).toBe('src/index.ts');
      expect(result.value.matches[0].fragment).toBe('const search = () => {}');
      expect(result.value.matches[1].path).toBe('src/search.ts');
    }
  });

  it('returns empty results when no matches found', async () => {
    const mockFetch = async () => {
      return new Response(JSON.stringify({
        total_count: 0,
        incomplete_results: false,
        items: [],
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    const ctx = await createContext({ fetch: mockFetch, token: 'ghp_test token' });
    const result = await searchSearch(ctx, 'nonexistent term');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.totalMatches).toBe(0);
      expect(result.value.matches).toHaveLength(0);
    }
  });

  it('returns NotFoundError for 404 response', async () => {
    const mockFetch = async () => new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
    const ctx = await createContext({ fetch: mockFetch, token: 'ghp_test token' });
    const result = await searchSearch(ctx, 'search', { repo: 'owner/nonexistent' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(isNotFoundError(result.error as SdkError)).toBe(true);
    }
  });

  it('returns RateLimitError for 403 response', async () => {
    const mockFetch = async () => new Response(JSON.stringify({ message: 'Rate limit exceeded' }), { status: 403, headers: { 'Retry-After': '60' } });
    const ctx = await createContext({ fetch: mockFetch, token: 'ghp_test token' });
    const result = await searchSearch(ctx, 'search');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(isRateLimitError(result.error as SdkError)).toBe(true);
    }
  });

  it('returns ServerError for 500 response', async () => {
    const mockFetch = async () => new Response(JSON.stringify({ message: 'Server Error' }), { status: 500 });
    const ctx = await createContext({ fetch: mockFetch, token: 'ghp_test token' });
    const result = await searchSearch(ctx, 'search');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(isServerError(result.error as SdkError)).toBe(true);
    }
  });

  it('returns AuthenticationError for 401 response', async () => {
    const mockFetch = async () => new Response(JSON.stringify({ message: 'Bad credentials' }), { status: 401 });
    const ctx = await createContext({ fetch: mockFetch, token: 'ghp_test invalid_token' });
    const result = await searchSearch(ctx, 'search');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(isAuthenticationError(result.error as SdkError)).toBe(true);
    }
  });

  it('returns AuthenticationError when no token provided', async () => {
    const mockFetch = async () => new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
    const ctx = await createContext({ fetch: mockFetch, token: undefined });
    const result = await searchSearch(ctx, 'search');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(isAuthenticationError(result.error as SdkError)).toBe(true);
    }
  });
});
