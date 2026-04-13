import { describe, it, expect, vi } from 'vitest';
import { createContext } from '../src/context.js';
import { searchSearch } from '../src/modules/search.js';
import { SearchError, AuthenticationError } from '../src/errors.js';

// Mock keytar to avoid OS keychain calls in tests
vi.mock('../src/internal/keychain.js', () => ({
  getToken: vi.fn().mockResolvedValue(null),
}));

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

  it('returns SearchError for 404 response', async () => {
    const mockFetch = async () => new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
    const ctx = await createContext({ fetch: mockFetch, token: 'ghp_test token' });
    const result = await searchSearch(ctx, 'search', { repo: 'owner/nonexistent' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBeInstanceOf(SearchError);
      expect(result.error.statusCode).toBe(404);
    }
  });

  it('returns SearchError for 403 response', async () => {
    const mockFetch = async () => new Response(JSON.stringify({ message: 'Rate limit exceeded' }), { status: 403, headers: { 'Retry-After': '60' } });
    const ctx = await createContext({ fetch: mockFetch, token: 'ghp_test token' });
    const result = await searchSearch(ctx, 'search');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBeInstanceOf(SearchError);
    }
  });

  it('returns SearchError for 500 response', async () => {
    const mockFetch = async () => new Response(JSON.stringify({ message: 'Server Error' }), { status: 500 });
    const ctx = await createContext({ fetch: mockFetch, token: 'ghp_test token' });
    const result = await searchSearch(ctx, 'search');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBeInstanceOf(SearchError);
      expect(result.error.statusCode).toBe(500);
    }
  });

  it('returns AuthenticationError for 401 response', async () => {
    const mockFetch = async () => new Response(JSON.stringify({ message: 'Bad credentials' }), { status: 401 });
    const ctx = await createContext({ fetch: mockFetch, token: 'ghp_test invalid_token' });
    const result = await searchSearch(ctx, 'search');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBeInstanceOf(AuthenticationError);
      expect(result.error.statusCode).toBe(401);
    }
  });

  it('returns AuthenticationError when no token provided', async () => {
    const mockFetch = async () => new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
    const ctx = await createContext({ fetch: mockFetch, token: undefined });
    const result = await searchSearch(ctx, 'search');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBeInstanceOf(AuthenticationError);
    }
  });
});
