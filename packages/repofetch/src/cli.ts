/**
 * CLI implementation using the SDK.
 */

import { createClient } from './index.js';
import { NotFoundError, RateLimitError } from '@nesalia/repofetch-sdk';

function showHelp() {
  console.log('Usage: repofetch <command> [options]');
  console.log('');
  console.log('Commands:');
  console.log('  ls <repo> [path]                            List repository contents');
  console.log('  read <repo> <path1> [path2] [path3...]     Read file contents');
  console.log('  auth status                                Check authentication status');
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
  const client = createClient({ token: process.env.GITHUB_TOKEN });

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
    case 'auth': {
      const subcommand = args[1];
      if (subcommand !== 'status') {
        console.log('Usage: repofetch auth status');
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
            const resetDate = new Date(limit.reset * 1000).toISOString();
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
