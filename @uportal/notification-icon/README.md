# Notification Icon

[![NPM Version](https://img.shields.io/npm/v/@uportal/notification-icon.svg)](https://www.npmjs.com/package/@uportal/notification-icon)
[![Maven Central](https://maven-badges.herokuapp.com/maven-central/org.webjars.npm/uportal__notification-icon/badge.svg)](https://maven-badges.herokuapp.com/maven-central/org.webjars.npm/uportal__notification-icon)

A bell that counts the user's unread notifications and opens a list of them.

```html
<script src="/resource-server/webjars/uportal__notification-icon/dist/notification-icon.min.js" defer></script>
<notification-icon
    see-all-notifications-url="/uPortal/p/notification-list"
    navigation-strategy="list"
></notification-icon>
```

The script needs no other script or stylesheet on the page.

[The Components](https://github.com/uPortal-Project/notification-web-components/blob/master/docs/en/developer/COMPONENTS.md#notification-icon)
describes its attributes, slots, custom properties and parts.
