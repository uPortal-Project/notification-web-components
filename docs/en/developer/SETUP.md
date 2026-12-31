# Setup Notification Web Components Locally

## Prerequisites

1.  [Git][]
2.  [Node.js][], the version in _.nvmrc_ (using [NVM][] is recommended)

## Installation

1.  `git clone https://github.com/uPortal-Project/notification-web-components`
2.  `cd notification-web-components`
3.  `npm ci`
4.  `npx playwright install`, for the tests

## Running the Components Locally

`npm start` serves a page with all components and sample notifications.

## Testing

`npm run check`, `npm test`, and `npm run build && npm run test:e2e`. [Automation](AUTOMATION.md) lists all scripts.

[git]: https://git-scm.com/download
[node.js]: https://nodejs.org/en/download/
[nvm]: https://github.com/nvm-sh/nvm#readme
