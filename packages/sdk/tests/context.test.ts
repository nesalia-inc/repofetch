/**
 * Tests for context creation functions.
 */

import { describe, it, expect, vi } from 'vitest';
import { createContext, createClient, resolveConfig } from '../src/context.js';

// Mock keytar to avoid OS keychain calls in tests
vi.mock('../src/internal/keychain.js', () => ({
  getToken: vi.fn().mockResolvedValue(null),
}));

describe('resolveConfig', () => {
  it('returns default values when no config provided', async () => {
    const config = await resolveConfig({});

    expect(config.token).toBeNull();
    expect(config.baseUrl).toBe('https://api.github.com');
    expect(typeof config.fetch).toBe('function');
  });

  it('uses provided token', async () => {
    const config = await resolveConfig({ token: 'my-token' });
    expect(config.token).toBe('my-token');
  });

  it('uses null token when explicitly set', async () => {
    const config = await resolveConfig({ token: null });
    expect(config.token).toBeNull();
  });

  it('uses provided baseUrl', async () => {
    const config = await resolveConfig({ baseUrl: 'https://github.mycompany.com/api/v3' });
    expect(config.baseUrl).toBe('https://github.mycompany.com/api/v3');
  });

  it('uses provided fetch', async () => {
    const customFetch = async () => new Response();
    const config = await resolveConfig({ fetch: customFetch });
    expect(config.fetch).toBe(customFetch);
  });
});

describe('createContext', () => {
  it('creates a context object with config', async () => {
    const ctx = await createContext({ token: 'test-token' });

    expect(ctx).toHaveProperty('config');
    expect(ctx.config.token).toBe('test-token');
    expect(ctx.config.baseUrl).toBe('https://api.github.com');
  });

  it('context can be used with standalone functions', async () => {
    const ctx = await createContext({ token: 'test-token' });

    expect(typeof ctx.config.token).toBe('string');
    expect(typeof ctx.config.fetch).toBe('function');
  });
});

describe('createClient', () => {
  it('creates a client with all modules attached', async () => {
    const client = await createClient({ token: 'test-token' });

    expect(client).toHaveProperty('repos');
    expect(client).toHaveProperty('search');
    expect(client).toHaveProperty('tree');
    expect(client).toHaveProperty('auth');
  });

  it('client repos module has all methods', async () => {
    const client = await createClient({ token: 'test-token' });

    expect(typeof client.repos.ls).toBe('function');
    expect(typeof client.repos.read).toBe('function');
    expect(typeof client.repos.getMetadata).toBe('function');
  });

  it('client search module has search method', async () => {
    const client = await createClient({ token: 'test-token' });

    expect(typeof client.search.search).toBe('function');
  });

  it('client tree module has getTree method', async () => {
    const client = await createClient({ token: 'test-token' });

    expect(typeof client.tree.getTree).toBe('function');
  });

  it('client auth module has getStatus method', async () => {
    const client = await createClient({ token: 'test-token' });

    expect(typeof client.auth.getStatus).toBe('function');
  });

  it('passes config through context to functions', async () => {
    let capturedConfig = null;

    const mockFetch = async (url: string, options?: RequestInit) => {
      capturedConfig = options?.headers;
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const client = await createClient({ token: 'my-token', fetch: mockFetch });

    await client.repos.ls('owner/repo', 'src');

    expect(capturedConfig).toEqual({
      'Accept': 'application/vnd.github.v3+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Authorization': 'Bearer my-token',
    });
  });
});
