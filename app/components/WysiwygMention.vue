<script setup lang="ts">
import { nodeViewProps, NodeViewWrapper } from '@tiptap/vue-3'

import { findWysiwygMention } from '../functions/find-wysiwyg-mention'

import { useWysiwygStore } from '../stores/wysiwyg.store'

const props = defineProps(nodeViewProps)

// Read from the props each time: ProseMirror reuses the view for an updated node (e.g. a paste over it)
const node = computed(() => props.node)

const { editor, mentions, mentionClass, mentionStyle } = useWysiwygStore()

const isEditable = computed(() => editor.value?.isEditable)

// A mention of a picker's section renders as that section says
const mentionItem = computed(() => findWysiwygMention(mentions.value ?? [], node.value.attrs.mentionType))

// Sectioned mentions carry no trigger character; the section's icon tells a task from a doc
const sectionIcon = computed(() => {
  return !mentionItem.value?.char && 'icon' in (mentionItem.value ?? {})
    ? (mentionItem.value as { icon?: string }).icon
    : undefined
})

const label = computed(() => {
  const { resolveFnc } = mentionItem.value ?? {}

  const _label = (mentionItem.value?.char ?? '')
    + (node.value.attrs.label ?? node.value.attrs.id)
    + (mentionItem.value?.appendChar ?? '')

  if (mentionItem.value?.resolveFnc) {
    return resolveFnc?.({
      id: node.value.attrs.id,
      label: node.value.attrs.label,
      mention: mentionItem.value,
      resolvedLabel: _label,
      type: node.value.attrs.mentionType,
    }) ?? _label
  }

  return _label
})
</script>

<template>
  <NodeViewWrapper
    as="span"
    data-type="mention"
    :data-mention-type="node.attrs.mentionType"
    :data-id="node.attrs.id"
    :data-label="node.attrs.label"
    class="wysiwyg-mention"
    :class="{ 'is-editable': isEditable }"
    data-drag-handle
  >
    <span
      v-if="!mentionItem?.render?.wysiwygComponent"
      class="wysiwyg-mention__text"
      :class="mentionClass"
      :style="mentionStyle"
    >
      <span
        v-if="sectionIcon"
        class="wysiwyg-mention__icon"
        :class="sectionIcon"
      />{{ label }}
    </span>

    <Component
      :is="mentionItem?.render?.wysiwygComponent"
      v-else
      :id="node.attrs.id"
      :label="node.attrs.label"
      :resolved-label="label"
      :type="node.attrs.mentionType"
    />
  </NodeViewWrapper>
</template>

<style lang="scss" scoped>
.wysiwyg-mention {
  display: inline;

  &.ProseMirror-selectednode {
    border-radius: var(--radius-custom);
    outline-style: solid;
    outline-width: 1px;
    outline-offset: 2px;
    outline-color: var(--color-secondary-ink);
    outline-style: solid;
  }

  &.is-editable {
    cursor: move;
  }

  // Sits in the line like text: same line height, a tint instead of a border
  &__text {
    border-radius: calc(var(--spacing) * 1);
    padding: 1px calc(var(--spacing) * 1);
    font-weight: var(--font-weight-medium);
    white-space: nowrap;
    box-decoration-break: clone;
    -webkit-box-decoration-break: clone;
  }

  &__icon {
    display: inline-block;
    width: 0.95em;
    height: 0.95em;
    margin-right: 0.2em;
    vertical-align: -0.12em;
    opacity: 0.8;
  }
}
</style>
