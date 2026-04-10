import { describe, it, expect } from 'vitest';
import { ping } from '../src/index';

describe('ping', () => {
  it('should return pong', () => {
    expect(ping()).toBe('pong');
  });
});
