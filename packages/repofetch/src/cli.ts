#!/usr/bin/env node
/**
 * CLI implementation using the SDK.
 */

import { createClient } from './index.js';
import { NotFoundError, RateLimitError, AuthenticationError } from '@nesalia/repofetch-sdk';
import { setToken, getToken, deleteToken } from '@nesalia/repofetch-sdk';
import { homedir } from 'os';
import { join } from 'path';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'fs';

// Alias management
const ALIASES_PATH = join(homedir(), '.config', 'repofetch', 'aliases.json');

function ensureConfigDir(): void {
  const dir = join(homedir(), '.config', 'repofetch');
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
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

// Helper type guard functions for SDK errors
function isNotFoundError(error: unknown): error is { name: string; args: Record<string, unknown> } {
  return (error as { name: string })?.name === 'NotFoundError';
}

function isRateLimitError(error: unknown): error is { name: string; args: Record<string, unknown> } {
  return (error as { name: string })?.name === 'RateLimitError';
}

function isAuthenticationError(error: unknown): error is { name: string; args: Record<string, unknown> } {
  return (error as { name: string })?.name === 'AuthenticationError';
}

function getErrorMessage(error: unknown): string {
  return (error as { args: { message?: string } })?.args?.message || 'Unknown error';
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
}
async function main() {
  const args = process.argv.slice(2);
  // Only show global help if --help/-h is used alone or with no command
  if ((args.length === 1 && (args[0] === "--help" || args[0] === "-h")) || args.length === 0) {
    showHelp();
    return;
  }
  const command = args[0];
  const client = await createClient({ token: process.env.GITHUB_TOKEN });
  switch (command) {
    case "ls": {
      const repo = resolveAlias(args[1] || "");
      const path = args[2];
      if (!repo) { console.error("Error: repository required"); process.exit(1); }
      const result = await client.repos.ls(repo, path);
      if (result.ok) {
        console.log("Contents of " + repo + "/" + (path ?? "") + ":");
        result.value.items.forEach(item => {
          const prefix = item.type === "dir" ? "[DIR] " : "[FILE]";
          console.log("  " + prefix + " " + item.name);
        });
      } else { console.error("Error: " + getErrorMessage(result.error)); process.exit(1); }
      break;
    }
    case "read": {
      const repo = resolveAlias(args[1] || "");
      const paths = args.slice(2);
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
        if (isNotFoundError(error)) { console.error("Error: File not found"); }
        else if (isRateLimitError(error)) { console.error("Error: Rate limited. Retry after " + (error.args.retryAfter ?? 'unknown') + "s"); }
        else { console.error("Error: " + getErrorMessage(error)); }
        process.exit(1);
      }
      break;
    }
    case "search": {
      const searchArgs = args.slice(1);
      let query = "";
      let repo = "";
      const extensions = [];
      let limit = 30;
      for (let i = 0; i < searchArgs.length; i++) {
        const arg = searchArgs[i];
        if (arg === "-r" || arg === "--repo") { repo = resolveAlias(searchArgs[++i]); }
        else if (arg === "-e" || arg === "--ext") { extensions.push(searchArgs[++i]); }
        else if (arg === "--limit") { limit = parseInt(searchArgs[++i], 10); }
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
        else { console.error("Error: " + getErrorMessage(error)); }
        process.exit(1);
      }
      const { totalMatches, matches } = result.value;
      console.log("Search results for \"" + query + "\" in " + repo + ":");
      console.log("Found " + totalMatches + " matches");
      console.log("");
      for (let i = 0; i < matches.length; i++) {
        const match = matches[i];
        console.log((i + 1) + ". " + match.path + ":" + match.line);
        console.log("   " + match.fragment.trim());
        console.log("");
      }
      console.log("---");
      break;
    }
    case "tree": {
      const treeArgs = args.slice(1);
      let repo = "";
      let depth = 3;
      let branch = "main";
      for (let i = 0; i < treeArgs.length; i++) {
        const arg = treeArgs[i];
        if (arg === "--depth") { depth = parseInt(treeArgs[++i], 10); }
        else if (arg === "--branch") { branch = treeArgs[++i]; }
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
        if (isNotFoundError(error)) { console.error("Error: Repository not found"); }
        else if (isRateLimitError(error)) { console.error("Error: Rate limited. Retry after " + (error.args.retryAfter ?? 'unknown') + " seconds"); }
        else { console.error("Error: " + getErrorMessage(error)); }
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
          const connector = isEntryLast ? String.fromCharCode(96) + "--- " : "|--- ";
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
      const subcommand = args[1];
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
        const name = args[2];
        const repo = args[3];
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
        const name = args[2];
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
      const subcommand = args[1];
      if (subcommand === "set") {
        const token = args[2];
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
        catch (error) { console.error("Error: Failed to remove token"); process.exit(1); }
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
        console.error("Error: " + getErrorMessage(result.error));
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
