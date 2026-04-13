/**
 * Tests for context creation functions.
 */

import { describe, it, expect } from 'vitest';
import { createContext, createClient, resolveConfig } from '../src/context.js';
import type { GitHubContext } from '../src/context.js';

describe('resolveConfig', () => {
  it('returns default values when no config provided', () => {
    const config = resolveConfig({});
    
    expect(config.token).toBeNull();
    expect(config.baseUrl).toBe('https://api.github.com');
    expect(typeof config.fetch).toBe('function');
  });

  it('uses provided token', () => {
    const config = resolveConfig({ token: 'my-token' });
    expect(config.token).toBe('my-token');
  });

  it('uses null token when explicitly set', () => {
    const config = resolveConfig({ token: null });
    expect(config.token).toBeNull();
  });

  it('uses provided baseUrl', () => {
    const config = resolveConfig({ baseUrl: 'https://github.mycompany.com/api/v3' });
    expect(config.baseUrl).toBe('https://github.mycompany.com/api/v3');
  });

  it('uses provided fetch', () => {
    const customFetch = async () => new Response();
    const config = resolveConfig({ fetch: customFetch });
    expect(config.fetch).toBe(customFetch);
  });
});

describe('createContext', () => {
  it('creates a context object with config', () => {
    const ctx = createContext({ token: 'test-token' });
    
    expect(ctx).toHaveProperty('config');
    expect(ctx.config.token).toBe('test-token');
    expect(ctx.config.baseUrl).toBe('https://api.github.com');
  });

  it('context can be used with standalone functions', () => {
    const ctx = createContext({ token: 'test-token' });
    
    expect(typeof ctx.config.token).toBe('string');
    expect(typeof ctx.config.fetch).toBe('function');
  });
});

describe('createClient', () => {
  it('creates a client with all modules attached', () => {
    const client = createClient({ token: 'test-token' });
    
    expect(client).toHaveProperty('repos');
    expect(client).toHaveProperty('search');
    expect(client).toHaveProperty('tree');
    expect(client).toHaveProperty('auth');
  });

  it('client repos module has all methods', () => {
    const client = createClient({ token: 'test-token' });
    
    expect(typeof client.repos.ls).toBe('function');
    expect(typeof client.repos.read).toBe('function');
    expect(typeof client.repos.getMetadata).toBe('function');
  });

  it('client search module has search method', () => {
    const client = createClient({ token: 'test-token' });
    
    expect(typeof client.search.search).toBe('function');
  });

  it('client tree module has getTree method', () => {
    const client = createClient({ token: 'test-token' });
    
    expect(typeof client.tree.getTree).toBe('function');
  });

  it('client auth module has getStatus method', () => {
    const client = createClient({ token: 'test-token' });
    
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

    const client = createClient({ token: 'my-token', fetch: mockFetch });
    
    await client.repos.ls('owner/repo', 'src');
    
    expect(capturedConfig).toEqual({
      'Accept': 'application/vnd.github.v3+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Authorization': 'Bearer my-token',
    });
  });
});
