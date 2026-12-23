# ExtendedUI

Nuxt layer with larger components on top of UI: the `Wysiwyg` rich text editor, `MonacoEditor` and `Kanban`.

```sh
bun add @gentl/nuxt-extended-ui@next
```

```ts
export default defineNuxtConfig({
  extends: ['@gentl/nuxt-extended-ui'],
})
```

The package brings UI and Utilities. See [UI's install notes](https://github.com/gentlsro/ui/tree/3.0#install-from-npm)
for what the app lists itself.

To use sibling checkouts in `libs` instead, extend `./libs/ExtendedUI` and install the dependencies from this layer's
manifest in the host.
