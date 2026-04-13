#!/usr/bin/env node
/**
 * CLI implementation using the SDK.
 */

import { createClient } from './index.js';
import { NotFoundError, RateLimitError, AuthenticationError } from '@nesalia/repofetch-sdk';
import { setToken, getToken, deleteToken } from '@nesalia/repofetch-sdk';

function showHelp() {
  console.log('Usage: repofetch <command> [options]');
  console.log('');
  console.log('Commands:');
  console.log('  ls <repo> [path]                            List repository contents');
  console.log('  read <repo> <path1> [path2] [path3...]     Read file contents');
  console.log('  search "<query>" -r <owner/repo> [options] Search repository');
  console.log('  auth status                                Check authentication status');
  console.log('  auth set <token>                           Store token securely (OS keychain)');
  console.log('  auth logout                                Remove stored token');
  console.log('');
  console.log('Options:');
  console.log('  -h, --help                                 Show this help');
}

async function main() {
  const args = process.argv.slice(2);

  // Handle help flags early
  if (args.includes('--help') || args.includes('-h')) {
    showHelp();
    return;
  }

  if (args.length === 0) {
    showHelp();
    return;
  }

  const command = args[0];
  const client = await createClient({ token: process.env.GITHUB_TOKEN });

  switch (command) {
    case 'ls': {
      const repo = args[1];
      const path = args[2];
      if (!repo) {
        console.error('Error: repository required');
        console.log('Usage: repofetch ls <repo> [path]');
        process.exit(1);
      }
      const result = await client.repos.ls(repo, path);
      if (result.ok) {
        console.log(`Contents of ${repo}/${path ?? ''}:`);
        result.value.items.forEach(item => {
          const prefix = item.type === 'dir' ? '[DIR] ' : '[FILE]';
          console.log(`  ${prefix} ${item.name}`);
        });
      } else {
        console.error(`Error: ${result.error.message}`);
        process.exit(1);
      }
      break;
    }
    case 'read': {
      const repo = args[1];
      const paths = args.slice(2);
      if (!repo) {
        console.error('Error: repository required');
        console.log('Usage: repofetch read <repo> <path1> [path2] [path3...]');
        process.exit(1);
      }
      if (paths.length === 0) {
        console.error('Error: at least one path required');
        console.log('Usage: repofetch read <repo> <path1> [path2] [path3...]');
        process.exit(1);
      }
      const result = await client.repos.read(repo, ...paths);
      if (result.ok) {
        for (const file of result.value.files) {
          console.log(`Contents of ${repo}/${file.path}:`);
          console.log('');
          console.log(file.content);
          console.log('');
          console.log('---');
        }
      } else {
        const error = result.error;
        if (error instanceof NotFoundError) {
          console.error(`Error: File not found`);
        } else if (error instanceof RateLimitError) {
          console.error(`Error: Rate limited. Retry after ${error.retryAfter}s`);
        } else {
          console.error(`Error: ${error.message}`);
        }
        process.exit(1);
      }
      break;
    }
    case 'search': {
      // Parse search command arguments
      const searchArgs = args.slice(1);
      let query = '';
      let repo = '';
      const extensions: string[] = [];
      let limit = 30;

      // Parse arguments
      for (let i = 0; i < searchArgs.length; i++) {
        const arg = searchArgs[i];
        if (arg === '-r' || arg === '--repo') {
          repo = searchArgs[++i];
        } else if (arg === '-e' || arg === '--ext') {
          extensions.push(searchArgs[++i]);
        } else if (arg === '--limit') {
          limit = parseInt(searchArgs[++i], 10);
        } else if (!query && !arg.startsWith('-')) {
          // First non-option argument is the query
          query = arg;
        }
      }

      if (!query) {
        console.error('Error: search query required');
        console.log('Usage: repofetch search "<query>" -r <owner/repo> [options]');
        process.exit(1);
      }

      if (!repo) {
        console.error('Error: repository required (-r, --repo <owner/repo>)');
        console.log('Usage: repofetch search "<query>" -r <owner/repo> [options]');
        process.exit(1);
      }

      const options: { ext?: string[]; limit?: number } = {};
      if (extensions.length > 0) {
        options.ext = extensions;
      }
      if (limit !== 30) {
        options.limit = limit;
      }

      const result = await client.search.search(query, { repo, ...options });

      if (!result.ok) {
        const error = result.error;
        if (error instanceof AuthenticationError) {
          console.error('Error: Authentication required for search. Use a GitHub token or set GITHUB_TOKEN environment variable.');
        } else {
          console.error(`Error: ${error.message}`);
        }
        process.exit(1);
      }

      const { totalMatches, matches } = result.value;
      console.log(`Search results for "${query}" in ${repo}:`);
      console.log(`Found ${totalMatches} matches`);
      console.log('');

      for (let i = 0; i < matches.length; i++) {
        const match = matches[i];
        console.log(`${i + 1}. ${match.path}:${match.line}`);
        console.log(`   ${match.fragment.trim()}`);
        console.log('');
      }

      console.log('---');
      break;
    }
    case 'auth': {
      const subcommand = args[1];

      if (subcommand === 'set') {
        const token = args[2];
        if (!token) {
          console.error('Error: token required');
          console.log('Usage: repofetch auth set <token>');
          process.exit(1);
        }
        try {
          // Verify token before storing
          const testClient = await createClient({ token });
          const result = await testClient.auth.getStatus();
          if (!result.ok || !result.value.authenticated) {
            console.error('Error: Invalid token');
            process.exit(1);
          }
          await setToken(token);
          console.log('Token stored securely.');
          console.log(`Logged in as: ${result.value.user}`);
        } catch (error) {
          console.error('Error: Failed to store token');
          if (error instanceof Error) {
            console.error(error.message);
          }
          process.exit(1);
        }
        break;
      }

      if (subcommand === 'logout') {
        try {
          await deleteToken();
          console.log('Token removed.');
        } catch (error) {
          console.error('Error: Failed to remove token');
          process.exit(1);
        }
        break;
      }

      if (subcommand !== 'status') {
        console.log('Usage: repofetch auth [status|set <token>|logout]');
        process.exit(1);
      }

      const result = await client.auth.getStatus();
      if (result.ok) {
        const { authenticated, user, rateLimits } = result.value;
        console.log(`Authenticated: ${authenticated ? 'yes' : 'no'}`);
        if (user) {
          console.log(`User: ${user}`);
        }
        console.log('Rate Limits:');
        for (const [key, limit] of Object.entries(rateLimits)) {
          const label = key.charAt(0).toUpperCase() + key.slice(1);
          if (limit.reset) {
            const resetDate = new Date(limit.reset * 1000).toLocaleString();
            console.log(`  ${label}: ${limit.remaining}/${limit.limit} (resets at ${resetDate})`);
          } else {
            console.log(`  ${label}: ${limit.remaining}/${limit.limit} (unauthenticated)`);
          }
        }
      } else {
        console.log('Authenticated: error');
        console.error(`Error: ${result.error.message}`);
        process.exit(1);
      }
      break;
    }
    default:
      console.log(`Unknown command: ${command}`);
      showHelp();
      process.exit(1);
  }
}

main().catch(console.error);
