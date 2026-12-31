# Using `-SNAPSHOT` Builds in uPortal-start

A local build of the components can be tried in a portal before it is released: pack it as
`-SNAPSHOT` WebJars, install them in the Maven Local repository, and name their version in
[uPortal-start][].

## Building `-SNAPSHOT` WebJars

[Gradle][] packs what `npm` has built, so build first. Gradle needs Java 17 or later.

```bash
npm run build
./gradlew install
```

The version is the one in each _package.json_ with `-SNAPSHOT` added, such as
`2.0.0-alpha.0-SNAPSHOT`.

## Using Them in uPortal-start

Set the version in _gradle.properties_, at the root of uPortal-start:

```properties
notificationWebComponentsVersion=2.0.0-alpha.0-SNAPSHOT
```

Then deploy the resource server, which contains the WebJars, and start the portal:

```bash
./gradlew tomcatStop
./gradlew :overlays:resource-server:tomcatDeploy
./gradlew tomcatStart
```

[gradle]: https://gradle.org/
[uportal-start]: https://github.com/uPortal-Project/uPortal-start
