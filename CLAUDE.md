# repofetch

**What it does:** A CLI tool that gives AI assistants surgical access to GitHub repositories via the GitHub API.

**The problem it solves:** AI agents hallucinate about library implementations. Cloning repos locally doesn't scale. repofetch provides context-aware code extraction on demand.

**Who it's for:** Developers using AI coding assistants that need accurate, up-to-date context about specific repositories.

**Key features:**
- Query GitHub repos without cloning them
- Read file contents, list directories, search code
- Type-safe SDK for programmatic use
- Functional error handling with typed errors

---

## Engineering Standards

This project targets millions of users. Code must meet senior/principal level standards:

- **No shortcuts:** Every decision must scale to millions of requests
- **Exhaustive error handling:** Every error path must be handled, never silently ignored
- **Breaking changes are expensive:** Public APIs must remain stable
- **Type safety is mandatory:** No `any`, no implicit casts, no loose types
- **Tests are required:** New features need tests; bug fixes need regression tests
- **Documentation is mandatory:** Internal logic must be documented for future maintainers
