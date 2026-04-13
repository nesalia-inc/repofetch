import { describe, it, expect, vi } from 'vitest';
import { createContext } from '../src/context.js';
import { reposRead, reposGetMetadata } from '../src/modules/repos.js';
import { NotFoundError, ServerError } from '../src/sdk-errors.js';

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

function isServerError(error: SdkError): boolean {
  return error.name === 'ServerError';
}

// Helper to encode a plain string to base64 for mocking GitHub file content
const encodeBase64 = (str: string) => btoa(str);

describe('reposRead', () => {
  it('returns file content on successful single file read', async () => {
    const fileContent = 'export const hello = "world";';
    const mockFetch = async () => {
      return new Response(
        JSON.stringify({
          name: 'index.ts',
          path: 'src/index.ts',
          sha: 'abc123',
          size: fileContent.length,
          type: 'file',
          content: encodeBase64(fileContent),
          download_url: 'https://raw.githubusercontent.com/owner/repo/main/src/index.ts',
          url: 'https://api.github.com/repos/owner/repo/contents/src/index.ts',
          git_url: null,
          html_url: 'https://github.com/owner/repo/blob/main/src/index.ts',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const ctx = await createContext({ fetch: mockFetch });
    const result = await reposRead(ctx, 'owner/repo', ['src/index.ts']);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.repo).toBe('owner/repo');
      expect(result.value.files).toHaveLength(1);
      expect(result.value.files[0].path).toBe('src/index.ts');
      expect(result.value.files[0].content).toBe(fileContent);
      expect(result.value.files[0].sha).toBe('abc123');
    }
  });

  it('returns multiple file contents on successful multi-file read', async () => {
    const files = [
      {
        name: 'index.ts',
        path: 'src/index.ts',
        sha: 'abc123',
        content: 'export {};',
      },
      {
        name: 'utils.ts',
        path: 'src/utils.ts',
        sha: 'def456',
        content: 'export const util = 1;',
      },
    ];

    let callIndex = 0;
    const mockFetch = async () => {
      const file = files[callIndex++];
      return new Response(
        JSON.stringify({
          name: file.name,
          path: file.path,
          sha: file.sha,
          size: file.content.length,
          type: 'file',
          content: encodeBase64(file.content),
          download_url: `https://raw.githubusercontent.com/owner/repo/main/${file.path}`,
          url: `https://api.github.com/repos/owner/repo/contents/${file.path}`,
          git_url: null,
          html_url: `https://github.com/owner/repo/blob/main/${file.path}`,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const ctx = await createContext({ fetch: mockFetch });
    const result = await reposRead(ctx, 'owner/repo', ['src/index.ts', 'src/utils.ts']);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.repo).toBe('owner/repo');
      expect(result.value.files).toHaveLength(2);
      expect(result.value.files[0].path).toBe('src/index.ts');
      expect(result.value.files[0].sha).toBe('abc123');
      expect(result.value.files[1].path).toBe('src/utils.ts');
      expect(result.value.files[1].sha).toBe('def456');
    }
  });

  it('returns NotFoundError for 404 response on non-existent file', async () => {
    const mockFetch = async () =>
      new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });

    const ctx = await createContext({ fetch: mockFetch });
    const result = await reposRead(ctx, 'owner/repo', ['nonexistent.ts']);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(isNotFoundError(result.error as SdkError)).toBe(true);
    }
  });

  it('returns ServerError for 500 response', async () => {
    const mockFetch = async () =>
      new Response(JSON.stringify({ message: 'Internal Server Error' }), { status: 500 });

    const ctx = await createContext({ fetch: mockFetch });
    const result = await reposRead(ctx, 'owner/repo', ['src/index.ts']);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(isServerError(result.error as SdkError)).toBe(true);
    }
  });
});

describe('reposGetMetadata', () => {
  it('returns repository metadata on success', async () => {
    const mockFetch = async () =>
      new Response(
        JSON.stringify({
          name: 'repo',
          full_name: 'owner/repo',
          owner: { login: 'owner' },
          description: 'A test repository',
          default_branch: 'main',
          stargazers_count: 42,
          forks_count: 7,
          language: 'TypeScript',
          private: false,
          html_url: 'https://github.com/owner/repo',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );

    const ctx = await createContext({ fetch: mockFetch });
    const result = await reposGetMetadata(ctx, 'owner/repo');

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.name).toBe('repo');
      expect(result.value.owner).toBe('owner');
      expect(result.value.description).toBe('A test repository');
      expect(result.value.defaultBranch).toBe('main');
      expect(result.value.stargazerCount).toBe(42);
      expect(result.value.forkCount).toBe(7);
      expect(result.value.language).toBe('TypeScript');
      expect(result.value.isPrivate).toBe(false);
      expect(result.value.url).toBe('https://github.com/owner/repo');
    }
  });

  it('returns NotFoundError for 404 response on non-existent repo', async () => {
    const mockFetch = async () =>
      new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });

    const ctx = await createContext({ fetch: mockFetch });
    const result = await reposGetMetadata(ctx, 'owner/nonexistent');

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(isNotFoundError(result.error as SdkError)).toBe(true);
    }
  });

  it('returns ServerError for 500 response', async () => {
    const mockFetch = async () =>
      new Response(JSON.stringify({ message: 'Internal Server Error' }), { status: 500 });

    const ctx = await createContext({ fetch: mockFetch });
    const result = await reposGetMetadata(ctx, 'owner/repo');

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(isServerError(result.error as SdkError)).toBe(true);
    }
  });
});
