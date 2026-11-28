# Working on Nyapyu

- Keep changes focused and code, UI copy, documentation, and commit messages in English.
- Use only the public AnimeTosho Feed API for catalog data. Keep credentials, private endpoints, personal paths, production logs, and agent state out of source, fixtures, and contributions.
- Keep terminal rendering separate from HTTP and parsing. Add modules as they gain a concrete responsibility.
- Use synthetic fixtures and make tests runnable without a live Feed connection.
- Run `bun run check` and `bun test` before handing over a change. For visual changes, include the terminal and any sizes tested.
- Use one purpose per commit and an imperative subject, for example `feat(tui): add the title screen`. Publishing and pushing are maintainer actions.
