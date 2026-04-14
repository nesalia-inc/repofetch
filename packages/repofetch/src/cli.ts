#!/usr/bin/env node
/**
 * CLI implementation using the SDK.
 */

import { createClient } from './index.js';
import { setToken, deleteToken } from '@nesalia/repofetch-sdk';
import { homedir } from 'os';
import { join } from 'path';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'fs';
import { chmod } from 'fs/promises';


// Helper type guard functions for SDK errors
function isAuthenticationError(error: unknown): error is { name: string; args: Record<string, unknown> } {
  return (error as { name: string })?.name === 'AuthenticationError';
}


// Alias management
const ALIASES_PATH = join(homedir(), '.config', 'repofetch', 'aliases.json');

function ensureConfigDir(): void {
  const dir = join(homedir(), '.config', 'repofetch');
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
    chmod(dir, 0o700); // Owner-only access
  }
}

function loadAliases(): Record<string, string> {
  try {
    ensureConfigDir();
    if (existsSync(ALIASES_PATH)) {
      return JSON.parse(readFileSync(ALIASES_PATH, 'utf-8'));
    }
  } catch {}
  return {};
}

function saveAliases(aliases: Record<string, string>): void {
  ensureConfigDir();
  writeFileSync(ALIASES_PATH, JSON.stringify(aliases, null, 2));
}

function resolveAlias(repo: string): string {
  if (repo.includes('/')) return repo;
  const aliases = loadAliases();
  return aliases[repo] || repo;
}

function getErrorMessage(error: unknown): string {
  return (error as { args: { message?: string } })?.args?.message || 'Unknown error';
}

function outputError(error: unknown, jsonFlag: boolean): void {
  if (jsonFlag) {
    const errorObj = {
      error: {
        name: (error as { name: string })?.name || 'UnknownError',
        message: getErrorMessage(error),
        args: (error as { args?: Record<string, unknown> })?.args,
      }
    };
    console.error(JSON.stringify(errorObj));
  } else {
    console.error("Error: " + getErrorMessage(error));
  }
}

function showHelp() {
  console.log('Usage: repofetch <command> [options]');
  console.log('');
  console.log('Commands:');
  console.log('  ls <repo> [path]                            List repository contents');
  console.log('  read <repo> <path1> [path2] [path3...]     Read file contents');
  console.log('  search "<query>" -r <owner/repo> [options] Search repository');
  console.log('  tree <repo> [options]                      Show repository tree structure');
  console.log('  alias set <name> <repo>                    Create a shortcut');
  console.log('  alias rm <name>                            Remove a shortcut');
  console.log('  alias list                                 List all shortcuts');
  console.log('  auth status                                Check authentication status');
  console.log('  auth set <token>                           Store token securely (OS keychain)');
  console.log('  auth logout                                Remove stored token');
  console.log('');
  console.log('Options:');
  console.log('  -h, --help                                 Show this help');
  console.log('  --json                                    Output errors as JSON');
}
async function main() {
  const args = process.argv.slice(2);

  // Detect --json flag for machine-readable output
  const jsonFlag = args.includes('--json');
  const filteredArgs = args.filter(arg => arg !== '--json');

  // Only show global help if --help/-h is used alone or with no command
  if ((filteredArgs.length === 1 && (filteredArgs[0] === "--help" || filteredArgs[0] === "-h")) || filteredArgs.length === 0) {
    showHelp();
    return;
  }
  const command = filteredArgs[0];
  const client = await createClient({ token: process.env.GITHUB_TOKEN });
  switch (command) {
    case "ls": {
      const repo = resolveAlias(filteredArgs[1] || "");
      const path = filteredArgs[2];
      if (!repo) { console.error("Error: repository required"); process.exit(1); }
      const result = await client.repos.ls(repo, path);
      if (result.ok) {
        console.log("Contents of " + repo + "/" + (path ?? "") + ":");
        result.value.items.forEach(item => {
          const prefix = item.type === "dir" ? "[DIR] " : "[FILE]";
          console.log("  " + prefix + " " + item.name);
        });
      } else { outputError(result.error, jsonFlag); process.exit(1); }
      break;
    }
    case "read": {
      const repo = resolveAlias(filteredArgs[1] || "");
      const paths = filteredArgs.slice(2);
      if (!repo) { console.error("Error: repository required"); process.exit(1); }
      if (paths.length === 0) { console.error("Error: at least one path required"); process.exit(1); }
      const result = await client.repos.read(repo, ...paths);
      if (result.ok) {
        for (const file of result.value.files) {
          console.log("Contents of " + repo + "/" + file.path + ":");
          console.log("");
          console.log(file.content);
          console.log("");
          console.log("---");
        }
      } else {
        const error = result.error;
        const errorName = (error as { name: string }).name;
        if (errorName === 'NotFoundError') { console.error(`Error: Not found${(error.args as { repo?: string }).repo ? ` (${(error.args as { repo?: string }).repo})` : ''}`); }
        else if (errorName === 'RateLimitError') { console.error("Error: Rate limited. Retry after " + ((error.args as { retryAfter?: number }).retryAfter ?? 'unknown') + "s"); }
        else { outputError(error, jsonFlag); }
        process.exit(1);
      }
      break;
    }
    case "search": {
      const searchArgs = filteredArgs.slice(1);
      let query = "";
      let repo = "";
      const extensions: string[] = [];
      let limit = 30;
      for (let i = 0; i < searchArgs.length; i++) {
        const arg = searchArgs[i] ?? '';
        if (arg === "-r" || arg === "--repo") { repo = resolveAlias(searchArgs[++i] ?? ''); }
        else if (arg === "-e" || arg === "--ext") { extensions.push(searchArgs[++i] ?? ''); }
        else if (arg === "--limit") { limit = parseInt(searchArgs[++i] ?? '30', 10); }
        else if (!query && !arg.startsWith("-")) { query = arg; }
      }
      if (!query) { console.error("Error: search query required"); process.exit(1); }
      if (!repo) { console.error("Error: repository required (-r, --repo <owner/repo>)"); process.exit(1); }
      const options: { ext?: string[]; limit?: number } = {};
      if (extensions.length > 0) { options.ext = extensions; }
      if (limit !== 30) { options.limit = limit; }
      const result = await client.search.search(query, { repo, ...options });
      if (!result.ok) {
        const error = result.error;
        if (isAuthenticationError(error)) { console.error("Error: Authentication required for search."); }
        else { outputError(error, jsonFlag); }
        process.exit(1);
      }
      const { totalMatches, matches } = result.value;
      console.log("Search results for \"" + query + "\" in " + repo + ":");
      console.log("Found " + totalMatches + " matches");
      console.log("");
      for (let i = 0; i < matches.length; i++) {
        const match = matches[i];
        if (!match) continue;
        console.log((i + 1) + ". " + match.path + ":" + match.line);
        console.log("   " + match.fragment.trim());
        console.log("");
      }
      console.log("---");
      break;
    }
    case "tree": {
      const treeArgs = filteredArgs.slice(1);
      let repo = "";
      let depth = 3;
      let branch = "main";
      for (let i = 0; i < treeArgs.length; i++) {
        const arg = treeArgs[i] ?? '';
        if (arg === "--depth") { depth = parseInt(treeArgs[++i] ?? '3', 10); }
        else if (arg === "--branch") { branch = treeArgs[++i] ?? 'main'; }
        else if (!arg.startsWith("-")) { repo = resolveAlias(arg); }
      }
      if (!repo) {
        console.error("Error: repository required");
        console.log("Usage: repofetch tree <owner/repo> [options]");
        console.log("Options:");
        console.log("  --depth <n>    Maximum depth (default: 3)");
        console.log("  --branch <n>  Target branch (default: main)");
        process.exit(1);
      }
      const result = await client.tree.getTree(repo, { depth, branch });
      if (!result.ok) {
        const error = result.error;
        const errorName = (error as { name: string }).name;
        if (errorName === 'NotFoundError') { console.error("Error: Repository not found"); }
        else if (errorName === 'RateLimitError') { console.error("Error: Rate limited. Retry after " + ((error.args as { retryAfter?: number }).retryAfter ?? 'unknown') + " seconds"); }
        else { outputError(error, jsonFlag); }
        process.exit(1);
      }
      console.log("Tree of " + repo + " (branch: " + branch + "):");
      console.log("");
      const printTree = (node: Record<string, unknown>, prefix?: string, isLast?: boolean) => {
        if (prefix === undefined) prefix = "";
        if (isLast === undefined) isLast = true;
        const entries = Object.entries(node);
        entries.forEach(([name, value], index) => {
          const isEntryLast = index === entries.length - 1;
          const connector = isEntryLast ? '└── ' : '│   ';
          const newPrefix = prefix + (isEntryLast ? "    " : "|   ");
          console.log(prefix + connector + name);
          if (value !== "file" && typeof value === "object" && value !== null) {
            printTree(value as Record<string, unknown>, newPrefix, isEntryLast);
          }
        });
      };
      printTree(result.value.tree, "", true);
      break;
    }
    case "alias": {
      const subcommand = filteredArgs[1];
      if (subcommand === "--help" || subcommand === "-h" || subcommand === "help") {
        console.log("Usage: repofetch alias <command> [options]");
        console.log("");
        console.log("Commands:");
        console.log("  alias list                           List all shortcuts");
        console.log("  alias set <name> <owner/repo>       Create a shortcut");
        console.log("  alias rm <name>                      Remove a shortcut");
        break;
      }
      const aliases = loadAliases();
      if (subcommand === "list") {
        const names = Object.keys(aliases);
        if (names.length === 0) {
          console.log("No aliases configured. Use 'repofetch alias set <name> <owner/repo>'");
        } else {
          console.log("Aliases:");
          for (const name of names) {
            console.log("  " + name + "  -> " + aliases[name]);
          }
        }
        break;
      }
      if (subcommand === "set") {
        const name = filteredArgs[2];
        const repo = filteredArgs[3];
        if (!name || !repo) { console.error("Error: name and repo required"); process.exit(1); }
        // Verify repo exists
        const testClient = await createClient({ token: process.env.GITHUB_TOKEN });
        const result = await testClient.repos.ls(repo);
        if (!result.ok) { console.error("Error: Could not verify repository"); process.exit(1); }
        aliases[name] = repo;
        saveAliases(aliases);
        console.log("Alias '" + name + "' set to '" + repo + "'");
        break;
      }
      if (subcommand === "rm") {
        const name = filteredArgs[2];
        if (!name) { console.error("Error: name required"); process.exit(1); }
        if (!aliases[name]) { console.error("Alias '" + name + "' not found"); process.exit(1); }
        delete aliases[name];
        saveAliases(aliases);
        console.log("Alias '" + name + "' removed");
        break;
      }
      console.log("Usage: repofetch alias [set <name> <repo>|rm <name>|list]");
      process.exit(1);
      break;
    }
    case "auth": {
      const subcommand = filteredArgs[1];
      if (subcommand === "set") {
        const token = filteredArgs[2];
        if (!token) { console.error("Error: token required"); process.exit(1); }
        try {
          const testClient = await createClient({ token });
          const result = await testClient.auth.getStatus();
          if (!result.ok || !result.value.authenticated) { console.error("Error: Invalid token"); process.exit(1); }
          await setToken(token);
          console.log("Token stored securely.");
          console.log("Logged in as: " + result.value.user);
        } catch (error) {
          console.error("Error: Failed to store token");
          if (error instanceof Error) { console.error(error.message); }
          process.exit(1);
        }
        break;
      }
      if (subcommand === "logout") {
        try { await deleteToken(); console.log("Token removed."); }
        catch { console.error("Error: Failed to remove token"); process.exit(1); }
        break;
      }
      if (subcommand !== "status") {
        console.log("Usage: repofetch auth [status|set <token>|logout]");
        process.exit(1);
      }
      const result = await client.auth.getStatus();
      if (result.ok) {
        const { authenticated, user, rateLimits } = result.value;
        console.log("Authenticated: " + (authenticated ? "yes" : "no"));
        if (user) { console.log("User: " + user); }
        console.log("Rate Limits:");
        for (const [key, limit] of Object.entries(rateLimits)) {
          const label = key.charAt(0).toUpperCase() + key.slice(1);
          if (limit.reset) {
            const resetDate = new Date(limit.reset * 1000).toLocaleString();
            console.log("  " + label + ": " + limit.remaining + "/" + limit.limit + " (resets at " + resetDate + ")");
          } else {
            console.log("  " + label + ": " + limit.remaining + "/" + limit.limit + " (unauthenticated)");
          }
        }
      } else {
        console.log("Authenticated: error");
        outputError(result.error, jsonFlag);
        process.exit(1);
      }
      break;
    }
    default:
      console.log("Unknown command: " + command);
      showHelp();
      process.exit(1);
  }
}

main().catch(console.error);
