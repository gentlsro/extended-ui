<script setup lang="ts">
import type { IListItem } from '$uiProps'

import type { IWysiwygMentionSection, IWysiwygMentionSectionItem } from '../types/wysiwyg-mention.type'

import { useWysiwygStore } from '../stores/wysiwyg.store'

type IRow = {
  id: string
  label: string
  sectionLabel: string
  section: IWysiwygMentionSection
  item?: IWysiwygMentionSectionItem
  isMore?: boolean
}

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
  const shownSections = isAll
    ? sections.value
    : sections.value.filter(section => section.type === activeType.value)
  const limit = isAll
    ? (search ? SEARCH_LIMIT : OVERVIEW_LIMIT)
    : SECTION_LIMIT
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
      ? [
          ...shown,
          {
            id: `${section.type}:more`,
            label: section.moreLabel ?? section.label,
            sectionLabel: section.label,
            section,
            isMore: true,
          },
        ]
      : shown
  })
}

const loadRowsDebounced = useDebounceFn(loadRows, 150)

watch(mentionSearch, () => loadRowsDebounced())
watch(activeType, () => loadRows())
loadRows()

const groupBy = [
  new GroupItem<IRow>({ field: 'sectionLabel' }),
]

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
      :search-config="{ enabled: false, inputProps: { autofocus: false } }"
      :sorting-config="{ enabled: false }"
      :selection-config="{ enabled: true }"
      :ui="{
        row: 'flex items-center rounded-custom w-full cursor-pointer px-0! data-[highlighted]:bg-slate-100 dark:data-[highlighted]:bg-slate-800',
        group: 'flex items-end w-full px-1.5 pt-1.5 pb-0.5 cursor-default select-none',
      }"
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
  display: flex;
  height: calc(var(--spacing) * 100);
  max-height: calc(100vh - 16px);

  &__rail {
    display: flex;
    flex-shrink: 0;
    scrollbar-width: none;
    flex-direction: column;
    gap: var(--spacing);
    overflow-y: auto;
    border-right-style: solid;
    border-right-width: 1px;
    border-color: light-dark(rgb(var(--color-border-rgb, 212 212 212)), rgb(var(--color-border-rgb, 82 82 82)));
    padding: var(--spacing);
  }

  &__rail-btn {
    position: relative;
    display: flex;
    height: calc(var(--spacing) * 7);
    width: calc(var(--spacing) * 7);
    cursor: pointer;
    align-items: center;
    justify-content: center;
    border-radius: var(--radius-custom);
    color: light-dark(rgb(var(--color-text-muted-rgb, 82 82 82)), rgb(var(--color-text-muted-rgb, 163 163 163)));
    &:hover {
      @media (hover: hover) {
        background-color: var(--color-slate-100);
      }
    }
    &:hover {
      @media (hover: hover) {
        &:where(.dark, .dark *) {
          background-color: var(--color-slate-800);
        }
      }
    }

    &.is-active {
      background-color: var(--color-slate-100);
      color: var(--color-black);
      &:where(.dark, .dark *) {
        background-color: var(--color-slate-800);
      }
      &:where(.dark, .dark *) {
        color: var(--color-white);
      }

      &::before {
        position: absolute;
        top: calc(var(--spacing) * 1.5);
        bottom: calc(var(--spacing) * 1.5);
        left: calc(var(--spacing) * -1);
        width: calc(var(--spacing) * 0.5);
        background-color: var(--color-primary);
        --tw-content: '';
        content: var(--tw-content);
        &:where(.dark, .dark *) {
          background-color: var(--color-blue-400);
        }
      }
    }
  }

  &__list {
    position: relative;
    min-width: 0px;
    flex-grow: 1;
    padding: var(--spacing);
  }

  &__loading {
    display: flex;
    min-height: calc(var(--spacing) * 30);
    min-width: 0px;
    flex-grow: 1;
    align-items: center;
    justify-content: center;
  }

  &__refreshing {
    position: absolute;
    top: calc(var(--spacing) * 1.5);
    right: calc(var(--spacing) * 2);
    z-index: 1;
    height: calc(var(--spacing) * 4) !important;
    width: calc(var(--spacing) * 8) !important;
  }

  &__section {
    color: light-dark(rgb(var(--color-text-muted-rgb, 82 82 82)), rgb(var(--color-text-muted-rgb, 163 163 163)));
    letter-spacing: 0.025em;
    font-size: 0.875rem;
    line-height: 1.25rem;
    font-size: calc(11 / 16 * 1rem);
  }

  &__more {
    display: flex;
    width: 100%;
    align-items: center;
    justify-content: space-between;
    padding-inline: calc(var(--spacing) * 1.5);
    padding-block: var(--spacing);
    font-size: calc(13 / 16 * 1rem);
    color: light-dark(rgb(var(--color-text-muted-rgb, 82 82 82)), rgb(var(--color-text-muted-rgb, 163 163 163)));
  }

  &__row {
    display: flex;
    width: 100%;
    min-width: 0px;
    align-items: center;
    gap: calc(var(--spacing) * 2);
    padding-inline: calc(var(--spacing) * 1.5);
    padding-block: var(--spacing);
  }

  &__row-icon {
    height: calc(var(--spacing) * 4);
    width: calc(var(--spacing) * 4);
    flex-shrink: 0;
    color: light-dark(rgb(var(--color-text-muted-rgb, 82 82 82)), rgb(var(--color-text-muted-rgb, 163 163 163)));
  }

  &__row-text {
    display: flex;
    min-width: 0px;
    flex-direction: column;
  }

  &__row-label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: calc(13 / 16 * 1rem);
    line-height: var(--leading-tight);
  }

  &__row-description {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: light-dark(rgb(var(--color-text-muted-rgb, 82 82 82)), rgb(var(--color-text-muted-rgb, 163 163 163)));
    letter-spacing: 0.025em;
    font-size: 0.875rem;
    line-height: 1.25rem;
    font-size: calc(11 / 16 * 1rem);
    line-height: var(--leading-tight);
  }
}
</style>
