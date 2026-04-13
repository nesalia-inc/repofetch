import { describe, it, expect } from 'vitest';
import { createClient } from '../src/index';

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
