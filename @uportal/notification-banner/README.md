# Notification Banner

[![NPM Version](https://img.shields.io/npm/v/@uportal/notification-banner.svg)](https://www.npmjs.com/package/@uportal/notification-banner)
[![Maven Central](https://maven-badges.herokuapp.com/maven-central/org.webjars.npm/uportal__notification-banner/badge.svg)](https://maven-badges.herokuapp.com/maven-central/org.webjars.npm/uportal__notification-banner)

Shows the user's notifications as banners, one below the other.

```html
<script src="/resource-server/webjars/uportal__notification-banner/dist/notification-banner.min.js" defer></script>
<notification-banner
    notification-api-url="/NotificationPortlet/api/v2/notifications?maxPriority=2"
></notification-banner>
```

The script needs no other script or stylesheet on the page.

[The Components](https://github.com/uPortal-Project/notification-web-components/blob/master/docs/en/developer/COMPONENTS.md#notification-banner)
describes its attributes, slots, custom properties and parts.
