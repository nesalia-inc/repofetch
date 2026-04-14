import { describe, it, expect, vi } from 'vitest';
import { createContext } from '../src/context.js';
import { request } from '../src/internal/fetch-transport.js';
import { ReposError } from '../src/sdk-errors.js';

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

describe('request', () => {
  it('returns ReposError when fetch throws', async () => {
    const mockFetch = async () => {
      throw new Error('Network error');
    };
    const ctx = await createContext({ fetch: mockFetch as typeof fetch });
    const result = await request<unknown>(ctx, '/repos/owner/repo/contents');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(isReposError(result.error as SdkError)).toBe(true);
      expect((result.error as SdkError).args.message).toBe('Network error');
    }
  });
});
