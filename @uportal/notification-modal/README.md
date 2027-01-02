# Notification Modal

[![NPM Version](https://img.shields.io/npm/v/@uportal/notification-modal.svg)](https://www.npmjs.com/package/@uportal/notification-modal)
[![Maven Central](https://maven-badges.herokuapp.com/maven-central/org.webjars.npm/uportal__notification-modal/badge.svg)](https://maven-badges.herokuapp.com/maven-central/org.webjars.npm/uportal__notification-modal)

Shows the user's notifications one after another in a modal dialog.

```html
<script src="/resource-server/webjars/uportal__notification-modal/dist/notification-modal.min.js" defer></script>
<notification-modal
    notification-api-url="/NotificationPortlet/api/v2/notifications?minPriority=3"
></notification-modal>
```

The script needs no other script or stylesheet on the page.

[The Components](https://github.com/uPortal-Project/notification-web-components/blob/master/docs/en/developer/COMPONENTS.md#notification-modal)
describes its attributes, slots, custom properties and parts.
