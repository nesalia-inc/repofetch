import { describe, it, expect, vi } from 'vitest';

// Mock the SDK's keytar module
vi.mock('@nesalia/repofetch-sdk', async () => {
  const actual = await vi.importActual('@nesalia/repofetch-sdk');
  return {
    ...actual,
    setToken: vi.fn().mockResolvedValue(undefined),
    getToken: vi.fn().mockResolvedValue(null),
    deleteToken: vi.fn().mockResolvedValue(undefined),
  };
});

import { createClient } from '@nesalia/repofetch-sdk';

describe('CLI', () => {
  it('should create a client', async () => {
    const client = await createClient();
    expect(client).toBeDefined();
    expect(client.repos).toBeDefined();
    expect(client.search).toBeDefined();
    expect(client.tree).toBeDefined();
    expect(client.auth).toBeDefined();
  });
});
