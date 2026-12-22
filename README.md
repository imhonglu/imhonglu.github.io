# imhonglu.github.io

My [personal website and blog](https://imhonglu.github.io/) in Korean and English, built with Astro.

## Local development

Install [mise](https://mise.jdx.dev/getting-started.html) and activate it in your shell.
Review [mise.toml](mise.toml), then run these commands from the repository root.

```sh
mise trust
mise install --locked
mise run setup
pnpm dev
```

Open the local URL printed by Astro to see the blog.

## Checks and builds

Run these commands from the repository root.

- `pnpm check` runs `astro sync`, `oxfmt --check`, `oxlint --type-check`, `astro check`, `cspell`, `knip`, Vitest, and `astro build` in order. It stops at the first failure.
- `pnpm fix` applies automatic lint fixes and formats files in place.
- `pnpm test` runs the Vitest suite once.
- `pnpm build` builds the production site in `./dist`.

## GitHub Pages

GitHub Actions runs the full check on every pull request.
The **Deploy** workflow publishes `./dist` to GitHub Pages after checks pass on pushes to `main` and manual runs on `main`.

## Guides

- [AGENTS.md](AGENTS.md) covers project conventions and verification.
- [mise.toml](mise.toml) lists tool versions and defines the `setup` and `update` tasks.
