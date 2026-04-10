# repofetch

repofetch is a CLI tool that bridges GitHub source code with AI context. It enables AI assistants to better understand and work with repository code by providing structured, context-aware access to GitHub repositories.

## Installation

```bash
npm install -g repofetch
```

## Quick Start

### Authentication

Before using repofetch, authenticate with your GitHub account:

```bash
repofetch auth --login
```

### Browse Repositories

List and explore repositories:

```bash
repofetch ls owner/repo
```

Replace `owner/repo` with the GitHub repository path (e.g., `facebook/react`).

## Documentation

For full documentation, including advanced usage, configuration options, and API reference, see [docs/PROJECT.md](./docs/PROJECT.md).

## License

This project is licensed under the MIT License - see the [LICENSE](./LICENSE) file for details.
