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

## State

The state of a component is in its XState machines, which it runs through `ActorController`. Both
follow the pattern of uPortal's own components. An element has no mutable fields, except the store of
the banner's dismissals, which tests replace.

-   **Input.** `willUpdate()` sends the properties to the machine at every update. A guard ignores
    what didn't change
-   **Rendering.** `render()` reads the snapshot and the properties. It also reads the time for a due
    date, and the language and the base address of the page
-   **Events.** Handlers send events. They only decide what needs the browser's event, such as the
    next item for a key
-   **Listeners and timers.** They are `fromCallback` actors. The state that needs one invokes it, and
    it ends with that state

What the element does in the page depends on which nodes it needs:

| What it does | Where it belongs |
| --- | --- |
| Something once with the nodes of the next render, such as moving the focus to a new item | The machine emits an event, and the option `effects` has the function for it |
| Something that holds while a state lasts, such as an open dialog or the place of a panel | `updated()`, or `hostUpdated()` in a controller, which compares the page with the state |
| Something with the nodes as they are now, such as sending a form that the next render replaces | A named action of the machine, for which the element has a function in `supply()` |

An error in one of these functions is logged, and the machine goes on. A controller's effects run before `updated()`. When a dialog is not open yet, its focus moves with
the code that opens it.

When an element moves in the page, its actors are restored, and a promise that was not settled starts
again. A request that must not be sent twice is an action for that reason. A timer of `after` is lost,
and one in a `fromCallback` actor starts again.

The rest stays outside a machine. The directive for a body keeps its nodes, because the user may have
typed into them. All components on a page share the list of wrong `token-origins` that were logged.

## Code Style

`npm run check` checks the formatting, lint rules and types. `npm run fix` corrects what it can.
Styles use logical properties (`margin-inline-start`), so that the components mirror on a
right-to-left page.

## Commit Message Style

This project follows the [conventional commit standard](https://conventionalcommits.org/).
