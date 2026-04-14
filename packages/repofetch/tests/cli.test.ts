import { describe, it, expect, vi, beforeEach } from 'vitest';
import { homedir } from 'os';
import { join } from 'path';

// Mock keytar to avoid OS keychain calls
vi.mock('@nesalia/repofetch-sdk', () => ({
  createClient: vi.fn().mockReturnValue({
    repos: { ls: vi.fn(), read: vi.fn(), getMetadata: vi.fn() },
    search: { search: vi.fn() },
    tree: { getTree: vi.fn() },
    auth: { getStatus: vi.fn() },
  }),
  setToken: vi.fn(),
  getToken: vi.fn(),
  deleteToken: vi.fn(),
}));

// Mock fs module - using factory to avoid hoisting issues
vi.mock('fs', () => ({
  existsSync: vi.fn(),
  readFileSync: vi.fn(),
  writeFileSync: vi.fn(),
  mkdirSync: vi.fn(),
}));

// Mock fs/promises for chmod
vi.mock('fs/promises', () => ({
  chmod: vi.fn(),
}));

// Import after mocking - use 'fs' module mocks
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs';

// Import CLI functions from cli-utils
import {
  resolveAlias,
  loadAliases,
  saveAliases,
  ensureConfigDir,
  isNotFoundError,
  isRateLimitError,
  isAuthenticationError,
  getErrorMessage,
  ALIASES_PATH,
} from '../src/cli-utils.js';

describe('CLI Helper Functions', () => {
  describe('resolveAlias', () => {
    it('returns original string if repo contains /', () => {
      expect(resolveAlias('owner/repo')).toBe('owner/repo');
      expect(resolveAlias('my-org/my-project')).toBe('my-org/my-project');
    });

    it('returns original string if no aliases exist and no / in repo', () => {
      vi.mocked(existsSync).mockReturnValue(false);
      vi.mocked(readFileSync).mockImplementation(() => {
        throw new Error('File not found');
      });

      const result = resolveAlias('somealias');
      expect(result).toBe('somealias');
    });

    it('returns resolved alias if found', () => {
      vi.mocked(existsSync).mockReturnValue(true);
      vi.mocked(readFileSync).mockReturnValue(JSON.stringify({ myalias: 'owner/repo' }));

      const result = resolveAlias('myalias');
      expect(result).toBe('owner/repo');
    });
  });

  describe('loadAliases', () => {
    const originalHomedir = homedir();
    const testAliasesPath = join(originalHomedir, '.config', 'repofetch', 'aliases.json');

    beforeEach(() => {
      vi.clearAllMocks();
    });

    it('returns empty object if file does not exist', () => {
      vi.mocked(existsSync).mockReturnValue(false);
      vi.mocked(readFileSync).mockImplementation(() => {
        throw new Error('File not found');
      });

      const result = loadAliases();
      expect(result).toEqual({});
    });

    it('returns parsed aliases if file exists', () => {
      const mockAliases = { myalias: 'owner/repo', another: 'org/project' };
      vi.mocked(existsSync).mockReturnValue(true);
      vi.mocked(readFileSync).mockReturnValue(JSON.stringify(mockAliases));

      const result = loadAliases();
      expect(result).toEqual(mockAliases);
    });

    it('returns empty object on JSON parse error', () => {
      vi.mocked(existsSync).mockReturnValue(true);
      vi.mocked(readFileSync).mockReturnValue('invalid json {');

      const result = loadAliases();
      expect(result).toEqual({});
    });
  });

  describe('saveAliases', () => {
    const originalHomedir = homedir();
    const testConfigDir = join(originalHomedir, '.config', 'repofetch');

    beforeEach(() => {
      vi.clearAllMocks();
      vi.mocked(existsSync).mockReturnValue(true);
    });

    it('writes aliases to file with proper formatting', () => {
      const mockAliases = { myalias: 'owner/repo' };

      saveAliases(mockAliases);

      expect(writeFileSync).toHaveBeenCalled();
      const writeCall = writeFileSync.mock.calls[0];
      const written = JSON.parse(writeCall[1] as string);
      expect(written).toEqual(mockAliases);
    });
  });

  describe('ensureConfigDir', () => {
    const originalHomedir = homedir();
    const testConfigDir = join(originalHomedir, '.config', 'repofetch');

    beforeEach(() => {
      vi.clearAllMocks();
    });

    it('creates directory if it does not exist', () => {
      vi.mocked(existsSync).mockReturnValue(false);

      ensureConfigDir();

      expect(mkdirSync).toHaveBeenCalledWith(testConfigDir, { recursive: true });
    });

    it('does not create directory if it already exists', () => {
      vi.mocked(existsSync).mockReturnValue(true);

      ensureConfigDir();

      expect(mkdirSync).not.toHaveBeenCalled();
    });
  });

  describe('Error Type Guards', () => {
    describe('isNotFoundError', () => {
      it('returns true for NotFoundError', () => {
        const error = { name: 'NotFoundError', args: { message: 'Not found' } };
        expect(isNotFoundError(error)).toBe(true);
      });

      it('returns false for other errors', () => {
        const error = { name: 'RateLimitError', args: { message: 'Rate limited' } };
        expect(isNotFoundError(error)).toBe(false);
      });

      it('returns false for null/undefined', () => {
        expect(isNotFoundError(null as unknown)).toBe(false);
        expect(isNotFoundError(undefined as unknown)).toBe(false);
      });
    });

    describe('isRateLimitError', () => {
      it('returns true for RateLimitError', () => {
        const error = { name: 'RateLimitError', args: { message: 'Rate limited', retryAfter: 60 } };
        expect(isRateLimitError(error)).toBe(true);
      });

      it('returns false for other errors', () => {
        const error = { name: 'NotFoundError', args: { message: 'Not found' } };
        expect(isRateLimitError(error)).toBe(false);
      });

      it('returns false for null/undefined', () => {
        expect(isRateLimitError(null as unknown)).toBe(false);
        expect(isRateLimitError(undefined as unknown)).toBe(false);
      });
    });

    describe('isAuthenticationError', () => {
      it('returns true for AuthenticationError', () => {
        const error = { name: 'AuthenticationError', args: { message: 'Auth required' } };
        expect(isAuthenticationError(error)).toBe(true);
      });

      it('returns false for other errors', () => {
        const error = { name: 'NotFoundError', args: { message: 'Not found' } };
        expect(isAuthenticationError(error)).toBe(false);
      });

      it('returns false for null/undefined', () => {
        expect(isAuthenticationError(null as unknown)).toBe(false);
        expect(isAuthenticationError(undefined as unknown)).toBe(false);
      });
    });
  });

  describe('getErrorMessage', () => {
    it('returns message from args.message', () => {
      const error = { name: 'NotFoundError', args: { message: 'File not found' } };
      expect(getErrorMessage(error)).toBe('File not found');
    });

    it('returns Unknown error if no message in args', () => {
      const error = { name: 'NotFoundError', args: {} };
      expect(getErrorMessage(error)).toBe('Unknown error');
    });

    it('returns Unknown error for null/undefined', () => {
      expect(getErrorMessage(null)).toBe('Unknown error');
      expect(getErrorMessage(undefined)).toBe('Unknown error');
    });

    it('returns Unknown error for objects without args', () => {
      const error = { name: 'SomeError' };
      expect(getErrorMessage(error)).toBe('Unknown error');
    });
  });

  describe('ALIASES_PATH', () => {
    it('is a valid path string', () => {
      expect(typeof ALIASES_PATH).toBe('string');
      expect(ALIASES_PATH).toContain('.config');
      expect(ALIASES_PATH).toContain('repofetch');
      expect(ALIASES_PATH).toContain('aliases.json');
    });
  });
});
