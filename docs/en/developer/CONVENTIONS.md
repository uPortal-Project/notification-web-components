# Conventions for Notification Web Components

The components are written like uPortal's own, which its
[ADR 0013](https://github.com/uPortal-Project/uPortal/tree/master/docs/developer/adr) describes: Lit
elements in TypeScript, with their states in XState machines.

## Folder Structure

-   _@uportal_ holds the components. Each folder is an npm package; its source is in _src_, and _dist_
    holds what is published
-   _src_ holds what the components share: the API client, the machine that loads notifications, the
    popup, the adapter between Lit and XState, and the helpers for tests
-   _e2e_ holds the Playwright specs, which test the built scripts in a page
-   _demo_ is a page with all components and sample notifications
-   _docs_ holds the documentation

## Differences from uPortal's own components

-   Each component is built into one file with everything it needs and no import or export. It works
    as the classic script of a portlet definition (`<script defer>`), which can't load a chunk that
    components share, and as a module
-   They have their own small stylesheets and don't use Bootstrap, because each script would carry a
    copy, and because they keep the look they had
-   Their texts are in English only, as before, except those of the banner's dismiss button. uPortal's components read theirs from the portal's
    message API, which has no keys for these

## Code Style

`npm run check` checks the formatting, lint rules and types. `npm run fix` corrects what it can.
Styles use logical properties (`margin-inline-start`), so that the components mirror on a
right-to-left page.

## Commit Message Style

This project follows the [conventional commit standard](https://conventionalcommits.org/).
