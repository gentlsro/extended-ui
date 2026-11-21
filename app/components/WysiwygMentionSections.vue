<script setup lang="ts">
import type { IListItem } from '$uiProps'

// Types
import type { IWysiwygMentionSection, IWysiwygMentionSectionItem } from '../types/wysiwyg-mention.type'

// Store
import { useWysiwygStore } from '../stores/wysiwyg.store'

type IRow = {
  id: string
  label: string
  sectionLabel: string
  section: IWysiwygMentionSection
  item?: IWysiwygMentionSectionItem
  isMore?: boolean
}

// Store
const { editor, mentionSearch, mentionListEl, mentionActive } = useWysiwygStore()

// Rows per section: a few of each in the overview, more while searching, many in one section
const OVERVIEW_LIMIT = 3
const SEARCH_LIMIT = 5
const SECTION_LIMIT = 30
const ALL = '__all__'

// The scroller's minimum row height; rows grow to their content, so section titles stay short
const ROW_MIN_HEIGHT = 24

const sections = computed(() => mentionActive.value?.sections ?? [])

// The picker is created on each `@`, so it always starts on every section
const activeType = ref(ALL)

const rows = shallowRef<IRow[]>([])
const isLoading = ref(false)
let requestId = 0

async function loadRows() {
  const search = (mentionSearch.value ?? '').trim()
  const isAll = activeType.value === ALL
  const shownSections = isAll ? sections.value : sections.value.filter(section => section.type === activeType.value)
  const limit = isAll ? (search ? SEARCH_LIMIT : OVERVIEW_LIMIT) : SECTION_LIMIT
  const id = ++requestId

  isLoading.value = true

  // One section failing to load leaves the others
  const results = await Promise.all(shownSections.map(async section => ({
    section,
    items: await section.loadData({ search, limit: limit + 1 }).catch(() => []),
  })))

  // A newer search wins
  if (id !== requestId) {
    return
  }

  isLoading.value = false
  rows.value = results.flatMap(({ section, items }) => {
    const shown: IRow[] = items.slice(0, limit).map(item => ({
      id: `${section.type}:${item.id}`,
      label: item.label,
      sectionLabel: section.label,
      section,
      item,
    }))

    const hasMore = isAll && items.length > limit

    return hasMore
      ? [...shown, {
          id: `${section.type}:more`,
          label: section.moreLabel ?? section.label,
          sectionLabel: section.label,
          section,
          isMore: true,
        }]
      : shown
  })
}

const loadRowsDebounced = useDebounceFn(loadRows, 150)

watch(mentionSearch, () => loadRowsDebounced())
watch(activeType, () => loadRows())
loadRows()

const groupBy = [new GroupItem<IRow>({ field: 'sectionLabel' })]

function handleSelect(listItem: IListItem<IRow>) {
  const row = listItem.ref

  if (!row || !editor.value) {
    return
  }

  // "All tasks": the rest of that section
  if (row.isMore) {
    activeType.value = row.section.type

    return
  }

  editor.value.commands.insertMention({
    id: String(row.item!.id),
    label: row.item!.label,
    mentionType: row.section.type,
    displayText: row.item!.label,
  })
}
</script>

<template>
  <div class="wysiwyg-mention-sections">
    <!-- Rail -->
    <div class="wysiwyg-mention-sections__rail">
      <button
        type="button"
        class="wysiwyg-mention-sections__rail-btn"
        :class="{ 'is-active': activeType === ALL }"
        :aria-label="$t('general.all')"
        data-testid="wysiwyg-mention-section-all"
        @click="activeType = ALL"
      >
        <Icon
          name="i-lucide:at-sign"
          class="w-4 h-4"
        />
      </button>

      <button
        v-for="section in sections"
        :key="section.type"
        type="button"
        class="wysiwyg-mention-sections__rail-btn"
        :class="{ 'is-active': activeType === section.type }"
        :aria-label="section.label"
        :title="section.label"
        :data-testid="`wysiwyg-mention-section-${section.type}`"
        @click="activeType = section.type"
      >
        <Icon
          :name="section.icon"
          class="w-4 h-4"
        />
      </button>
    </div>

    <!-- First rows on their way -->
    <div
      v-if="isLoading && !rows.length"
      class="wysiwyg-mention-sections__loading"
      data-testid="wysiwyg-mention-loading"
    >
      <LoaderInline class="h-5! w-12!" />
    </div>

    <!-- Rows; a new search keeps the previous ones shown until it loads -->
    <List
      v-else
      ref="mentionListEl"
      :items="rows"
      item-key="id"
      item-label="label"
      :group-by
      :scroller-config="{ rowHeight: ROW_MIN_HEIGHT }"
      :search-config="{ enabled: false }"
      :sorting-config="{ enabled: false }"
      :selection-config="{ enabled: true }"
      :ui="{
        rowClass: () => 'flex items-center rounded-custom w-full cursor-pointer p-x-0! [&.is-focused]:(bg-slate-100 dark:bg-slate-800)',
        rowGroupClass: () => 'flex items-end w-full p-x-1.5 p-t-1.5 p-b-0.5 cursor-default select-none',
      }"
      no-autofocus
      dense
      class="wysiwyg-mention-sections__list"
      data-testid="wysiwyg-mention-sections"
      @select:item="handleSelect"
    >
      <template #above>
        <LoaderInline
          v-if="isLoading"
          class="wysiwyg-mention-sections__refreshing"
          data-testid="wysiwyg-mention-loading"
        />
      </template>

      <template #item-group="{ row }">
        <span class="wysiwyg-mention-sections__section">
          {{ row.label }}
        </span>
      </template>

      <template #item="{ row }">
        <!-- The rest of a section -->
        <div
          v-if="row.ref.isMore"
          class="wysiwyg-mention-sections__more"
        >
          <span>{{ row.ref.label }}</span>

          <Icon
            name="i-lucide:chevron-right"
            class="w-4 h-4"
          />
        </div>

        <Component
          :is="row.ref.section.render.listItemComponent"
          v-else-if="row.ref.section.render?.listItemComponent"
          :item="row.ref.item"
        />

        <div
          v-else
          class="wysiwyg-mention-sections__row"
        >
          <Icon
            v-if="row.ref.item.icon"
            :name="row.ref.item.icon"
            class="wysiwyg-mention-sections__row-icon"
          />

          <div class="wysiwyg-mention-sections__row-text">
            <span class="wysiwyg-mention-sections__row-label">
              {{ row.ref.label }}
            </span>

            <span
              v-if="row.ref.item.description"
              class="wysiwyg-mention-sections__row-description"
            >
              {{ row.ref.item.description }}
            </span>
          </div>
        </div>
      </template>
    </List>
  </div>
</template>

<style scoped lang="scss">
.wysiwyg-mention-sections {
  // One height for every section, so the picker does not jump when switching them
  @apply flex h-100 max-h-[calc(100vh-16px)];

  &__rail {
    @apply flex flex-col gap-1 p-1 shrink-0 overflow-y-auto [scrollbar-width:none] border-r-1 border-ca;
  }

  &__rail-btn {
    @apply relative flex flex-center w-7 h-7 rounded-custom color-ca cursor-pointer
      hover:(bg-slate-100 dark:bg-slate-800);

    &.is-active {
      @apply color-black dark:color-white bg-slate-100 dark:bg-slate-800;

      &::before {
        @apply absolute content-empty left--1 top-1.5 bottom-1.5 w-0.5 bg-primary dark:bg-blue-400;
      }
    }
  }

  &__list {
    @apply relative grow min-w-0 p-1;
  }

  &__loading {
    @apply flex flex-center grow min-w-0 min-h-30;
  }

  &__refreshing {
    @apply absolute top-1.5 right-2 z-1 h-4! w-8!;
  }

  &__section {
    @apply font-rem-11 text-caption;
  }

  &__more {
    @apply flex items-center justify-between w-full p-x-1.5 p-y-1 font-rem-13 color-ca;
  }

  &__row {
    @apply flex items-center gap-2 w-full min-w-0 p-x-1.5 p-y-1;
  }

  &__row-icon {
    @apply w-4 h-4 shrink-0 color-ca;
  }

  &__row-text {
    @apply flex flex-col min-w-0;
  }

  &__row-label {
    @apply font-rem-13 leading-tight truncate;
  }

  &__row-description {
    @apply font-rem-11 leading-tight text-caption truncate;
  }
}
</style>
