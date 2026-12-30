# Working on ExtendedUI

This Nuxt layer extends UI, which extends Utilities. Application-specific behavior belongs in the consuming app.

- For sibling checkouts in `libs`, extend only `./libs/ExtendedUI`. Install this layer's dependencies alongside Vue in the host. Monaco loads `typescript-browser` on demand. Leave the host compiler and Vite aliases alone.
- Begin with `app/components` and `app/types`. Defaults and merge keys live in `app/ui-config.ts`. Check the actual `ui` type before supplying callbacks or string classes. Use complete Tailwind 4 classes and UI role tokens.
- Use `i-lucide:…` for standard actions. Keep static icons within UI's four packs, using Material Symbols for filled or specialized glyphs, VSCode Icons for file types and Emojione for flags. Give runtime names to `IconRenderer`.
- Keep optional editor code out of unrelated components and server startup. Load Monaco on the client and release models, providers, watchers and editor instances when replaced or unmounted.
- Preserve the Wysiwyg content format, cursor and focus across model updates. Test both typing and blur timing. Tiptap node views have renderer-specific constraints. Keep shared helpers independent of Vue instance internals.
- For Kanban, use the configured keys and gap. Pass `emit` explicitly to `useKanbanContainer(props, emit)`. Test reordering within a column and moving between columns.
- Bind `v-model:selection` to observe Kanban selection. A new drag involving a pending drop's source or destination cancels that drop. After approval, `move:item` fires synchronously. When neighboring positions leave no free integer, persist the updated positions for the whole destination column. A custom mapper receives the unwrapped column and may run once per card.
- Escape during a Kanban drag, or a card released outside the board, puts the item back and calls `sortableOptions.onCancel` instead of `onEnd`. Put cleanup needed after every drag in both, or listen to `drag:end`.
- In app-playground, run `bun run catalog Kanban` to discover a component contract, `bun run test:run packages/ExtendedUI/test` for regressions and `bun run typecheck` from the root. Verify browser interactions with the host's Playwright scenarios.

<!-- gentl-catalog:start -->
## API lookup

From a prepared Nuxt host, run `bun run catalog Kanban` or `bun run catalog --search "keywords"`.
If the host has no catalog script, run `bun <Utilities directory>/scripts/catalog.mjs` with the same arguments.
Check `propDetails`, `models`, `eventSignatures`, `slots` and `uiCallbacks` before composing a component. Defaults are source expressions before host overrides. Inspect the source for any `unresolved` entries.

This layer has 34 components (including internal files) and 62 callable or constructable exports. Pass several names in one command to share compiler work.

- `Kanban` requires `columns`, `items` ([source](app/components/Kanban.vue))

- `bun run catalog --recipe extended-ui/kanban-fields` — Move Kanban cards between columns using custom status, label and sort order fields.

<!-- API digest 20e511b082260079b143ee4affcb4967d9f24f5b5fd40199d68f607464b0255e -->
<!-- gentl-catalog:end -->
