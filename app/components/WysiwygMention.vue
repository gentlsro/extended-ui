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
      {{ label }}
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
  display: inline-flex;
  align-items: center;
  vertical-align: top;

  &.ProseMirror-selectednode {
    border-radius: var(--radius-custom);
    outline-style: solid;
    outline-width: 1px;
    outline-offset: 2px;
    outline-color: rgb(var(--color-secondary-rgb, 182 0 107));
    outline-style: solid;
  }

  &.is-editable {
    cursor: move;
  }

  &__text {
    border-radius: var(--radius-custom);
    padding-inline: calc(var(--spacing) * 1.5);
    padding-block: 1px;
    text-wrap: nowrap;
    font-style: italic;
  }
}
</style>
