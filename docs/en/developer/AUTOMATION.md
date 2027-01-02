# Automation in Notification Web Components

[Vite+][] (`vp`) builds, tests, lints and formats the code. It is a pinned development dependency, so
don't install it globally.

| Script | What it does |
| --- | --- |
| `npm start` | Serves the demo page |
| `npm run check` | Checks formatting, lint rules and types; `npm run fix` corrects them |
| `npm run lint:md` | Checks the documentation with [remark-lint][] |
| `npm test` | Runs the unit tests, and the browser tests in Chromium. Each source file needs 90% coverage |
| `npm run test:engines` | Runs the browser tests in Firefox and WebKit, without coverage |
| `npm run build` | Builds each component into its _dist_ folder |
| `npm run test:e2e` | Tests the built scripts with Playwright in Chromium, Firefox, WebKit and an emulated phone |
| `npm run test:e2e:legacy` | Runs the same specs on the Vue components of version 1.0.4, which it downloads |

## Tests

-   `*.unit.test.ts` run in Node, for logic without a page
-   `*.browser.test.ts` run in each browser engine, with a stub for `fetch` and an accessibility check with
    [axe-core][] in each state
-   `*.model.browser.test.ts` walk the paths through a state machine with `@xstate/graph`, and replay
    each on the real element
-   `e2e/*.spec.ts` run in each browser engine with a mock of the portal. They cover what a page can
    count on (see [The Components](COMPONENTS.md)), the keyboard and accessibility

`npx playwright install` gets the browsers of the pinned Playwright. To use another Chromium, set
`CHROMIUM_PATH` to its executable. Arguments go on to Playwright, as in
`npm run test:e2e -- --project chromium`, or `--project chromium-module` to load the scripts as modules.

[axe-core]: https://github.com/dequelabs/axe-core
[remark-lint]: https://github.com/remarkjs/remark-lint
[vite+]: https://viteplus.dev
