import { describe, it, expect, vi } from 'vitest';
import { createContext } from '../src/context.js';
import { treeGetTree } from '../src/modules/tree.js';
import { NotFoundError, RateLimitError, ServerError } from '../src/sdk-errors.js';

// Mock keytar to avoid OS keychain calls in tests
vi.mock('../src/internal/keychain.js', () => ({
  getToken: vi.fn().mockResolvedValue(null),
}));

// Helper type for SDK errors
type SdkError = {
  name: string;
  args: Record<string, unknown>;
};

function isReposError(error: SdkError): boolean {
  return error.name === 'ReposError';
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

describe('treeGetTree', () => {
  it('returns tree structure on success with nested structure', async () => {
    const mockFetch = async () => {
      return new Response(JSON.stringify({
        sha: 'abc123',
        url: 'https://api.github.com/repos/owner/repo/git/trees/main',
        truncated: false,
        tree: [
          { path: 'src/index.ts', mode: '100644', type: 'blob', sha: 'sha1' },
          { path: 'src/utils/helper.ts', mode: '100644', type: 'blob', sha: 'sha2' },
          { path: 'src/utils/nested/deep.ts', mode: '100644', type: 'blob', sha: 'sha3' },
          { path: 'README.md', mode: '100644', type: 'blob', sha: 'sha4' }
        ]
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    const ctx = await createContext({ fetch: mockFetch });
    const result = await treeGetTree(ctx, 'owner/repo');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.repo).toBe('owner/repo');
      expect(result.value.resolved).toBe('abc123');
      expect(result.value.truncated).toBe(false);
      expect(result.value.tree).toHaveProperty('src');
      expect(result.value.tree).toHaveProperty('README.md');
    }
  });

  it('returns tree with different depth options', async () => {
    const mockFetch = async () => {
      return new Response(JSON.stringify({
        sha: 'abc123',
        url: 'https://api.github.com/repos/owner/repo/git/trees/main',
        truncated: false,
        tree: [
          { path: 'src/index.ts', mode: '100644', type: 'blob', sha: 'sha1' },
          { path: 'src/utils/helper.ts', mode: '100644', type: 'blob', sha: 'sha2' },
          { path: 'src/utils/nested/deep.ts', mode: '100644', type: 'blob', sha: 'sha3' }
        ]
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    const ctx = await createContext({ fetch: mockFetch });
    const result = await treeGetTree(ctx, 'owner/repo', { depth: 1 });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.tree).toHaveProperty('src');
    }
  });

  it('returns tree with different branch options', async () => {
    const mockFetch = async () => {
      return new Response(JSON.stringify({
        sha: 'def456',
        url: 'https://api.github.com/repos/owner/repo/git/trees/develop',
        truncated: false,
        tree: [
          { path: 'feature.ts', mode: '100644', type: 'blob', sha: 'sha1' }
        ]
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    const ctx = await createContext({ fetch: mockFetch });
    const result = await treeGetTree(ctx, 'owner/repo', { branch: 'develop' });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.resolved).toBe('def456');
    }
  });

  it('returns NotFoundError for 404 response', async () => {
    const mockFetch = async () => new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
    const ctx = await createContext({ fetch: mockFetch });
    const result = await treeGetTree(ctx, 'owner/nonexistent');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(isNotFoundError(result.error as SdkError)).toBe(true);
    }
  });

  it('returns RateLimitError for 403 response', async () => {
    const mockFetch = async () => new Response(JSON.stringify({ message: 'Rate limit' }), { status: 403, headers: { 'Retry-After': '60' } });
    const ctx = await createContext({ fetch: mockFetch });
    const result = await treeGetTree(ctx, 'owner/repo');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(isRateLimitError(result.error as SdkError)).toBe(true);
    }
  });

  it('returns ServerError for 500 response', async () => {
    const mockFetch = async () => new Response(JSON.stringify({ message: 'Server Error' }), { status: 500 });
    const ctx = await createContext({ fetch: mockFetch });
    const result = await treeGetTree(ctx, 'owner/repo');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(isServerError(result.error as SdkError)).toBe(true);
    }
  });
});
