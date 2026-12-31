# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](http://keepachangelog.com/en/1.0.0/)
and this project adheres to [Semantic Versioning](http://semver.org/spec/v2.0.0.html).

## [Unreleased][]

[Changes from version 1](docs/en/developer/COMPONENTS.md#changes-from-version-1) has the details.

### Breaking Changes

-   The components are written with Lit and need no Vue on the page
-   Internet Explorer and the old Edge are no longer supported
-   The dialog of `notification-modal` has its own styles in its shadow root, so rules for `.modal` in a skin no longer reach it
-   Classes in the body of a notification, such as Bootstrap's, have no effect. Of its inline styles, only colors, text styles and the sizes of images and tables have one
-   `notification-list` opens the link of a notification with `GET`, no longer with `POST`
-   An API on another origin gets the ID token if the new attribute `token-origins` lists its origin. It gets no cookies

### Features

-   The script of every component also works with `type="module"`
-   Every component has parts for `::part()`, and `notification-modal` has custom properties
-   `notification-banner` has the attributes `notification-variant`, `notification-icon`, `notification-icon-size` and `refresh`, and custom properties
-   `notification-banner` has the attribute `dismissible`, which lets a person dismiss each alert
-   `notification-list` says when it couldn't load the notifications
-   Better keyboard support, focus handling and names for assistive technology

### Fixes

-   `notification-icon` uses `user-info-api-url`, closes with Escape or a click elsewhere in every browser, and stays inside the window

## [1.0.2][] - 2019-05-17

### Fixes

-   Instruct Babel to process `commonjs` in such a way that Webpack will package it appropriately (#45, #46)

## [1.0.1][] - 2019-05-15

### Fixes

-   Added transform-commonjs babel plugin (#26)
-   Applied styles to IE-specific dropdown (#42)
-   Fix issue with two windows opening on click (#43)
-   Fix default color map (#44)

### Docs

-   Add npm, maven, and build badges to readmes (#19)

### Chores

-   Lock file maintenance (#22, #23, #34, #39)
-   Update several dependencies (#18, #20, #21, #24, #25, #27, #28, #29, #30, #31, #32, #33, #35, #38, #40, #41)

## [1.0.0][] - 2019-04-11

### Features

-   `notification-banner` web component ported from the Apereo Notification portlet project
-   `notification-icon` web component ported from the Apereo Notification portlet project
-   `notification-list` web component newly implemented for this release
-   `notification-modal` web component ported from the Apereo Notification portlet project

[unreleased]: https://github.com/uPortal-contrib/notification-web-components/compare/v1.0.2...HEAD
[1.0.2]: https://github.com/uPortal-contrib/notification-web-components/compare/v1.0.1...v1.0.2
[1.0.1]: https://github.com/uPortal-contrib/notification-web-components/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/uPortal-contrib/notification-web-components/compare/8e68938ac614423ace91d01e6402e2daa6071100...v1.0.0
