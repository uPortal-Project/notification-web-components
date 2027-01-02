# The Components

What each component offers to a page, and what a page can count on. The specs in
[`e2e/`](../../../e2e) check it with the built scripts, and also with version 1.0.4, which was written
in Vue 2 (`npm run test:e2e:legacy`).

## All components

A page loads a component with a plain script and places its element. The script needs nothing else
from the page: no Vue, Bootstrap or Font Awesome.

```html
<script src="/resource-server/webjars/uportal__notification-icon/dist/notification-icon.min.js" defer></script>
<notification-icon see-all-notifications-url="/uPortal/p/notification-list"></notification-icon>
```

The same file also works with `type="module"`. The Web Component portlet type of uPortal 6 loads it that
way and places the element.

Each attribute is also a property, in camel case: `notification-api-url` is `notificationApiUrl`.
Removing an attribute brings its default back. When an attribute of the request changes, the
component loads its notifications again.

| Attribute | Default | Meaning |
| --- | --- | --- |
| `notification-api-url` | `/NotificationPortlet/api/v2/notifications` | The notification API |
| `user-info-api-url` (`oidc-url` for the list) | `/uPortal/api/v5-1/userinfo` | The portal's endpoint for the user's ID token |
| `token-origins` | none | Other origins that get the ID token, separated by spaces, see below |
| `debug` | off | Asks the API without an ID token, for a page without a portal. `debug`, `debug="true"` and `debug="false"` work. |

For an API that gets the ID token, a component makes two requests: a `GET` for the token, with the
user's cookies, and a `GET` to the notification API with the header `Authorization: Bearer <token>`.

**Another origin.** The ID token goes only to the page's own origin, unless the page allows others:

```html
<notification-list
    notification-api-url="https://api.example.edu/notifications"
    token-origins="https://api.example.edu https://api.example.edu:8443"
></notification-list>
```

Each entry is an exact `https` origin, as `location.origin` writes it: with the port if it isn't the
standard one, and without a path, a final slash or a wildcard. Other entries are ignored, with a message
in the console. An API on an origin that isn't in the list is asked without a token. No API on
another origin gets cookies.

The components don't dispatch events. A failed request is logged with `console.error`.

**Notifications.** A notification without the attribute `READ` counts as read. Titles, sources,
categories and labels are shown as text. The `body` of a notification is HTML and is cleaned before it
is shown: it can have formatting, links, images, tables and form fields, but no classes. Of its inline
styles, `color`, `background-color`, `font-size`, `font-style`, `font-weight`, `text-align` and
`text-decoration` stay, and `width` and `height` on images, tables and their cells, all with plain values
(no `var()` or `calc()`). A table wider than the component scrolls. Links accept relative addresses and
the schemes `http`, `https`, `mailto` and `tel`. Actions accept relative addresses, `http` and `https`,
and images also `data:image/`. The browser's
[Sanitizer API](https://developer.mozilla.org/docs/Web/API/HTML_Sanitizer_API) does the cleaning, or
[DOMPurify](https://github.com/cure53/DOMPurify) in a browser without it.

**Sizes and colors.** Lengths are in `rem`, so they follow the root font size of the page. Fonts come
from the page. The colors are those of Bootstrap 4, a little darker where the contrast was below WCAG
2.2 AA. A page changes them with custom properties on the element or on an ancestor such as `:root`,
and anything else with [`::part()`](https://developer.mozilla.org/docs/Web/CSS/::part).
`--notif-focus-color` is the color of the focus outline in every component.

## `<notification-banner>`

Shows each notification as an alert (`role="alert"`) with an icon, a title and a body. It shows
nothing without notifications, or when the request fails.

| Attribute | Default | Meaning |
| --- | --- | --- |
| `filter` | none | A query string for the API, such as `maxPriority=2` |
| `refresh` | `0` | Milliseconds after an answer until it asks again; `0` asks once |
| `dismissible` | off | Gives each alert a button that dismisses it |
| `notification-variant` | `info` | `info`, `primary`, `secondary`, `success`, `danger`, `warning`, `light` or `dark`; any other value takes the colors from the custom properties below |
| `notification-icon` | `info` | `info` or `exclamation-triangle` |
| `notification-icon-size` | `1x` | `xs`, `sm`, `lg`, or `1x` to `10x` |

With `dismissible` a person can dismiss an alert, and it stays away for them until they close the tab. A
new notification still shows. The dismissal is kept in the session storage under the user name in the ID
token (for everyone who uses the tab, if the API gets no token), by the
`id` of the notification, or by its title and body if it has none. The button is named after the alert
in English, Spanish or French, by the `lang` of the page. After a dismissal the focus goes to the button
of the next alert, else of the one before, else to the banner itself. Leave the attribute off for an urgent banner that has to stay visible.

| Custom property | Default |
| --- | --- |
| `--notif-banner-container-margin` | `1rem` |
| `--notif-banner-heading-text-color` | `white` (custom variant only, like the ones below) |
| `--notif-banner-body-text-color` | `white` |
| `--notif-banner-bg-color` | `#6c6c6c` |
| `--notif-banner-border-color` | the background color |
| `--notif-banner-border-radius` | `0.25rem` |
| `--notif-banner-item-margin` | `1rem` |

Parts: `alert`, `heading`, `body`, `dismiss`.

## `<notification-icon>`

A bell with the number of unread notifications, or `*` from ten on. Its button opens a panel with the
titles and a link to all notifications. The bell is white by default, for a dark header.

| Attribute | Default | Meaning |
| --- | --- | --- |
| `see-all-notifications-url` | `/uPortal/p/notification` | The page with all notifications |
| `count-all-notifications` | off | Counts all notifications, not only the unread ones |
| `navigation-strategy` | `link` | What a title does, see below |

With `navigation-strategy="link"` a title opens the notification's `url` in a new tab. A notification
that has the action `MarkAsReadAndRedirectAction` posts to that action's `apiUrl` in the same tab
instead, and the API redirects. With `list` a title goes to `see-all-notifications-url` with the
parameter `highlight=<id>`, which `<notification-list>` understands.

The button says what it counts ("Notifications: 2 unread"). The arrow keys open the panel and walk
through it, with Home and End. Escape closes it and gives the focus back to the button. A click or
focus elsewhere closes it too. The panel stays inside the window.

Slot: `empty`, for the panel without notifications (default "no unread notifications").

| Custom property | Default |
| --- | --- |
| `--notif-icon-fg-color`, `--notif-icon-fg-hover-color` | `#fff` |
| `--notif-icon-fg-alert-color`, `--notif-icon-bg-alert-color` | `#fff`, `#dc3545` |
| `--notif-heading-bg-color`, `--notif-heading-text-color` | `#e5e5e5`, `#56606a` |
| `--notif-item-border-color` | `#e5e5e5` |
| `--notif-unread-bg-color`, `--notif-read-bg-color` | `aliceblue`, `#fff` |

Parts: `button`, `count`, `menu`, `heading`, `item` (also `read`, `unread` or `see-all`).

## `<notification-list>`

An `<article>` for each notification: image or placeholder, title, body, categories, due date, source,
link and a menu of its actions. It says "No results found." when there are none, and what failed when
a request fails.

| Attribute | Default | Meaning |
| --- | --- | --- |
| `color-map` | `{}` | JSON with a placeholder color for each category. The first category of a notification counts. `Announcement`, `Holds` and `To-Do` have colors of their own. |

The parameter `highlight` in the address of the page highlights the notification with that id. The
portal renames it to `pP_highlight`, which works as well.

The link opens `url` in a new tab. An action posts to its `apiUrl` in a new tab. The menu has the keys
of an ARIA menu.

Slots: `header` and `footer`.

| Custom property | Default |
| --- | --- |
| `--notif-list-icon-ph-color` | `#999` |
| `--notif-list-link-color` | the page's `--bs-link-color`, else `#0062cc` |
| `--notif-unread-bg-color`, `--notif-read-bg-color` | `aliceblue`, `#fff` |
| `--notif-highlight-bg-color` | `honeydew` |
| `--notif-list-item-dd-width`, `--notif-list-item-dd-height` | `12px`, `28px` |

Parts: `header`, `item` (also `read`, `unread` and `highlight`), `heading`, `body`, `link`,
`placeholder`, `actions-button`, `menu`, `action`, `message`, `footer`.

## `<notification-modal>`

Shows the notifications one after another in a modal dialog. It shows nothing without notifications,
or when the request fails.

| Attribute | Default | Meaning |
| --- | --- | --- |
| `filter` | none | A query string for the API, such as `minPriority=3` |

The user closes a notification with its button, Escape or a click on the backdrop. A notification with
`availableActions` has a button for each of them and can't be closed in another way. The chosen action
gets a `POST` with the form fields in the notification's body. With `redirect: true` the browser goes
to the action's `apiUrl`. Otherwise the request runs in the background, to an address on the same
origin, and the next notification appears.

The dialog is a native `<dialog>`, so the page behind it is inert. The focus goes to the title of each
notification, and back to where it was after the last one. Tags in a title are left out.

| Custom property | Default |
| --- | --- |
| `--notif-modal-width` | `500px` |
| `--notif-modal-bg-color`, `--notif-modal-text-color` | the page's `--bs-body-bg` and `--bs-body-color`, else `#fff` and `#212529` |
| `--notif-modal-border-color`, `--notif-modal-border-radius` | the page's `--bs-border-color` and `--bs-border-radius-lg`, else `#dee2e6` and `0.3rem` |
| `--notif-modal-backdrop-color` | `rgb(0 0 0 / 50%)` |
| `--notif-modal-action-bg-color`, `--notif-modal-action-border-color`, `--notif-modal-action-text-color` | `#337ab7`, `#2e6da4`, `#fff`, as in uPortal's skin |

Parts: `dialog`, `header`, `heading`, `close`, `body`, `footer`, `action`.

## Changes from version 1

A portlet definition for version 1 works with version 2. Its script for Vue can go.

* **Modal.** Version 1 moved the dialog into the body of the page, where only the page's Bootstrap
  styled it. The dialog is now in the shadow root with its own styles. A skin that has rules for
  `.modal` uses the custom properties or parts instead.
* **Bodies.** Classes in a body, such as Bootstrap's, have no effect. Of the inline styles, only colors,
  text styles and the sizes of images and tables have one.
* **Icon.** Version 1 had different panels for Firefox and for the other browsers, where Escape and a
  click elsewhere didn't close it. All browsers now have the same one. `user-info-api-url` was ignored.
* **List.** The link of a notification is an ordinary link; version 1 opened it with a form `POST`. A
  failed request showed "No results found." or nothing.
* **Banner.** `notification-variant`, `notification-icon`, `notification-icon-size`, `refresh` and the
  custom properties weren't in a release before. `notification-variant` now has an effect for the
  Bootstrap variants.
* **Requests.** An API on another origin gets the ID token only if `token-origins` lists its origin, and it
  gets no cookies. In debug mode no `Authorization` header is sent; it was `Bearer null`. The icon no
  longer repeats a failed request.
* **Browsers.** Internet Explorer and the old Edge are no longer supported. The build is for browsers
  with ES2022 and `<dialog>`: Chrome and Edge from 119, Firefox from 111, and Safari from
  16.4. These also drop the ID token when an API redirects to another origin.
