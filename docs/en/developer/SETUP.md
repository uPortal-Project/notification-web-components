# Setup Notification Web Components Locally

## Prerequisites

1.  [Git][]
2.  [Node.js][], the version in _.node-version_

## Installation

1.  `git clone https://github.com/uPortal-Project/notification-web-components`
2.  `cd notification-web-components`
3.  Install Node.js, see below
4.  `npm ci`
5.  `npx playwright install`, for the tests

## Node.js

[fnm][] is recommended. It reads _.node-version_, so run this in the folder of the project:

```bash
fnm install
fnm use
```

[mise][] works too, once it is told to read that file:

```bash
mise settings add idiomatic_version_file_enable_tools node
mise install
```

## Running the Components Locally

`npm start` serves a page with all components and sample notifications.

## Testing

`npm run check`, `npm test`, and `npm run build && npm run test:e2e`. [Automation](AUTOMATION.md) lists all scripts.

[fnm]: https://github.com/Schniz/fnm#readme
[git]: https://git-scm.com/download
[mise]: https://mise.jdx.dev/lang/node.html
[node.js]: https://nodejs.org/en/download/
