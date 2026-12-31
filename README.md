# Notification Web Components

[![CI](https://github.com/uPortal-Project/notification-web-components/actions/workflows/CI.yml/badge.svg)](https://github.com/uPortal-Project/notification-web-components/actions/workflows/CI.yml)

> A collection of reusable, standardized, and accessible [web components][] for [uPortal][]

## Installation

There are couple options for installing components:

-   a [node][] package through [npm][] or [yarn][]
-   a [webjar][] through [gradle][] or [maven][]

```bash
# install with npm
npm install @uportal/{package name goes here}

# install with yarn
yarn add @uportal/{package name goes here}
```

_install with maven_

```xml
<dependency>
    <groupId>org.webjars.npm</groupId>
    <artifactId>uportal__{package name goes here}</artifactId>
    <version>{version number goes here}</version>
</dependency>
```

_install with gradle_

```gradle
runtimeOnly 'org.webjars.npm:uportal__{package name goes here}:{version number goes here}'
```

## Usage

Add the component's element, and a script tag for its JavaScript:

```html
<notification-icon></notification-icon>
<script src="node_modules/@uportal/notification-icon/dist/notification-icon.min.js" defer></script>
```

## Components

-   [Notification Banner](@uportal/notification-banner/README.md)
-   [Notification Icon](@uportal/notification-icon/README.md)
-   [Notification List](@uportal/notification-list/README.md)
-   [Notification Modal](@uportal/notification-modal/README.md)

[The Components](docs/en/developer/COMPONENTS.md) describes their attributes, slots, custom properties
and parts.

## Contribute

uPortal Components are built by people just like you! Check out [CONTRIBUTING.md][] for ways to get started.

Want to chat with the community and contributors? Join us in [Slack][] and the [Mailing List][]!

## Additional Topics

-   [Local Project Setup](docs/en/developer/SETUP.md)
-   [Using -SNAPSHOT Builds in uPortal-start](docs/en/developer/SNAPSHOT.md)
-   [Project Automation Tools](docs/en/developer/AUTOMATION.md)
-   [Project Conventions and Practices](docs/en/developer/CONVENTIONS.md)

[contributing.md]: CONTRIBUTING.md
[gradle]: https://docs.gradle.org
[mailing list]: https://groups.google.com/a/apereo.org/forum/#!forum/uportal-user
[maven]: http://maven.apache.org/
[node]: https://nodejs.org
[npm]: https://docs.npmjs.com/
[slack]: https://apereo.slack.com
[uportal]: https://github.com/uPortal-Project/uPortal
[web components]: https://www.webcomponents.org/introduction
[webjar]: https://www.webjars.org/
[yarn]: https://yarnpkg.com/en/
