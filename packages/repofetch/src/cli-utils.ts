/**
 * CLI utility functions for testing.
 * These are re-exported from cli.ts to allow unit testing.
 */

import { homedir } from 'os';
import { join } from 'path';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'fs';
import { chmod } from 'fs/promises';

// Alias management
export const ALIASES_PATH = join(homedir(), '.config', 'repofetch', 'aliases.json');

export function ensureConfigDir(): void {
  const dir = join(homedir(), '.config', 'repofetch');
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
    chmod(dir, 0o700); // Owner-only access
  }
}

export function loadAliases(): Record<string, string> {
  try {
    ensureConfigDir();
    if (existsSync(ALIASES_PATH)) {
      return JSON.parse(readFileSync(ALIASES_PATH, 'utf-8'));
    }
  } catch {}
  return {};
}

export function saveAliases(aliases: Record<string, string>): void {
  ensureConfigDir();
  writeFileSync(ALIASES_PATH, JSON.stringify(aliases, null, 2));
}

export function resolveAlias(repo: string): string {
  if (repo.includes('/')) return repo;
  const aliases = loadAliases();
  return aliases[repo] || repo;
}

// Helper type guard functions for SDK errors
export function isNotFoundError(error: unknown): error is { name: string; args: Record<string, unknown> } {
  return (error as { name: string })?.name === 'NotFoundError';
}

export function isRateLimitError(error: unknown): error is { name: string; args: Record<string, unknown> } {
  return (error as { name: string })?.name === 'RateLimitError';
}

export function isAuthenticationError(error: unknown): error is { name: string; args: Record<string, unknown> } {
  return (error as { name: string })?.name === 'AuthenticationError';
}

export function getErrorMessage(error: unknown): string {
  return (error as { args: { message?: string } })?.args?.message || 'Unknown error';
}
