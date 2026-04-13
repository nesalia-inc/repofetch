import { describe, it, expect, vi } from 'vitest';
import { createContext } from '../src/context.js';
import { reposLs } from '../src/modules/repos.js';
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

function isNotFoundError(error: SdkError): boolean {
  return error.name === 'NotFoundError';
}

function isRateLimitError(error: SdkError): boolean {
  return error.name === 'RateLimitError';
}

function isServerError(error: SdkError): boolean {
  return error.name === 'ServerError';
}

describe('reposLs', () => {
  it('returns directory contents on success', async () => {
    const mockFetch = async () => {
      return new Response(JSON.stringify([
        { name: 'file.ts', type: 'file', size: 1024, sha: 'abc123', html_url: 'https://github.com/owner/repo/blob/main/file.ts' },
        { name: 'subdir', type: 'dir', sha: 'def456', html_url: 'https://github.com/owner/repo/tree/main/subdir' }
      ]), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    const ctx = await createContext({ fetch: mockFetch });
    const result = await reposLs(ctx, 'owner/repo', 'src');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.repo).toBe('owner/repo');
      expect(result.value.items).toHaveLength(2);
    }
  });

  it('returns NotFoundError for 404 response', async () => {
    const mockFetch = async () => new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
    const ctx = await createContext({ fetch: mockFetch });
    const result = await reposLs(ctx, 'owner/nonexistent', 'path');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(isNotFoundError(result.error as SdkError)).toBe(true);
    }
  });

  it('returns RateLimitError for 403 response', async () => {
    const mockFetch = async () => new Response(JSON.stringify({ message: 'Rate limit' }), { status: 403, headers: { 'Retry-After': '60' } });
    const ctx = await createContext({ fetch: mockFetch });
    const result = await reposLs(ctx, 'owner/repo');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(isRateLimitError(result.error as SdkError)).toBe(true);
    }
  });

  it('returns ServerError for 500 response', async () => {
    const mockFetch = async () => new Response(JSON.stringify({ message: 'Server Error' }), { status: 500 });
    const ctx = await createContext({ fetch: mockFetch });
    const result = await reposLs(ctx, 'owner/repo');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(isServerError(result.error as SdkError)).toBe(true);
    }
  });
});
