/**
 * CLI implementation using the SDK.
 */

import { createClient } from './index.js';

async function main() {
  const args = process.argv.slice(2);
  
  if (args.length === 0) {
    console.log('Usage: repofetch <command> [options]');
    console.log('Commands:');
    console.log('  ls <repo> [path]  - List repository contents');
    console.log('  --help            - Show this help');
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
    default:
      console.log(`Unknown command: ${command}`);
      console.log('Use --help for usage information');
  }
}

main().catch(console.error);
