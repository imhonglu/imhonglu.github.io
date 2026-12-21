# imhonglu.github.io

My [personal website and blog](https://imhonglu.github.io/) in Korean and English, built with Astro.

## Local development

Install [Bun](https://bun.sh/), then run these commands from the repository root.

```sh
bun install
bun run dev
```

## Checks and builds

- `bun run check` runs Biome, Astro checks, tests, and the production build.
- `bun run test` runs the test suite.
- `bun run build` builds the site in `./dist`.

## GitHub Pages

GitHub Actions runs the full check on pull requests targeting `main`. Pushes to `main` and manual runs of the **Deploy** workflow also publish `./dist` to GitHub Pages after the checks pass.
