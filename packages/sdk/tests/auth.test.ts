import { describe, it, expect, vi } from 'vitest';
import { createContext } from '../src/context.js';
import { authGetStatus } from '../src/modules/auth.js';

// Mock keytar to avoid OS keychain calls in tests
vi.mock('../src/internal/keychain.js', () => ({
  getToken: vi.fn().mockResolvedValue(null),
}));

const mockUserResponse = {
  login: 'octocat',
  id: 1,
  avatar_url: 'https://github.com/images/error/octocat_happy.gif',
  html_url: 'https://github.com/octocat',
};

const mockRateLimitResponse = {
  resources: {
    core: { limit: 5000, remaining: 4999, reset: 1640000000, used: 1 },
    search: { limit: 30, remaining: 28, reset: 1640000000, used: 2 },
    code_search: { limit: 10, remaining: 10, reset: 1640000000, used: 0 },
    graphql: { limit: 5000, remaining: 4999, reset: 1640000000, used: 1 },
  },
};

describe('authGetStatus', () => {
  it('returns authenticated status with user info when valid token is provided', async () => {
    const mockFetch = async (url: string) => {
      if (url.includes('/user')) {
        return new Response(JSON.stringify(mockUserResponse), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(mockRateLimitResponse), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };
    const ctx = await createContext({ fetch: mockFetch, token: 'ghp_valid_token' });
    const result = await authGetStatus(ctx);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.authenticated).toBe(true);
      expect(result.value.user).toBe('octocat');
      expect(result.value.rateLimits).toBeDefined();
    }
  });

  it('returns unauthenticated status when no token is provided', async () => {
    const mockFetch = async () => {
      return new Response(JSON.stringify(mockRateLimitResponse), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };
    const ctx = await createContext({ fetch: mockFetch, token: null });
    const result = await authGetStatus(ctx);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.authenticated).toBe(false);
      expect(result.value.user).toBeNull();
    }
  });

  it('returns rate limit info even when token is invalid or expired (401)', async () => {
    const mockFetch = async (url: string) => {
      if (url.includes('/user')) {
        return new Response(JSON.stringify({ message: 'Bad credentials' }), {
          status: 401,
        });
      }
      return new Response(JSON.stringify(mockRateLimitResponse), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };
    const ctx = await createContext({ fetch: mockFetch, token: 'ghp_invalid_token' });
    const result = await authGetStatus(ctx);
    // Auth should still succeed since rate limit endpoint doesn't require auth
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.authenticated).toBe(false);
      expect(result.value.rateLimits).toBeDefined();
    }
  });

  it('returns detailed rate limit info in the response', async () => {
    const mockFetch = async (url: string) => {
      if (url.includes('/user')) {
        return new Response(JSON.stringify(mockUserResponse), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify(mockRateLimitResponse), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };
    const ctx = await createContext({ fetch: mockFetch, token: 'ghp_valid_token' });
    const result = await authGetStatus(ctx);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.rateLimits.core.limit).toBe(5000);
      expect(result.value.rateLimits.core.remaining).toBe(4999);
      expect(result.value.rateLimits.search.limit).toBe(30);
      expect(result.value.rateLimits.search.remaining).toBe(28);
      expect(result.value.rateLimits.code_search).toBeDefined();
      expect(result.value.rateLimits.graphql).toBeDefined();
    }
  });
});
