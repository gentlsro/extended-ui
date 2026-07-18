<script setup lang="ts">
// Store
import { useWysiwygStore } from '../../stores/wysiwyg.store'

// Store
const { editor, commandBtnProps } = useWysiwygStore()

// Bold & Italic & Underline
const isBold = computed(() => editor.value?.isActive('bold'))
const isItalic = computed(() => editor.value?.isActive('italic'))
const isUnderline = computed(() => editor.value?.isActive('underline'))
const isStrikethrough = computed(() => editor.value?.isActive('strike'))

function handleToggleBold() {
  editor.value?.chain().focus().toggleBold().run()
}

function handleToggleUnderline() {
  editor.value?.chain().focus().toggleUnderline().run()
}

function handleToggleItalic() {
  editor.value?.chain().focus().toggleItalic().run()
}

function handleToggleStrikethrough() {
  editor.value?.chain().focus().toggleStrike().run()
}
</script>

<template>
  <div flex="~ gap-px">
    <!-- Bold -->
    <Btn
      v-bind="commandBtnProps"
      icon="i-ant-design:bold-outlined"
      :class="{ 'is-active': isBold }"
      @click.stop.prevent="handleToggleBold"
      @mousedown.stop.prevent
    />

    <!-- Italic -->
    <Btn
      v-bind="commandBtnProps"
      icon="i-material-symbols:format-italic-rounded !w-4.5 !h-4.5"
      :class="{ 'is-active': isItalic }"
      @click.stop.prevent="handleToggleItalic"
      @mousedown.stop.prevent
    />

    <!-- Underline -->
    <Btn
      v-bind="commandBtnProps"
      icon="i-bi:type-underline !w-4.5 !h-4.5"
      :class="{ 'is-active': isUnderline }"
      @click.stop.prevent="handleToggleUnderline"
      @mousedown.stop.prevent
    />

    <!-- Strikethrough -->
    <Btn
      v-bind="commandBtnProps"
      icon="i-material-symbols:format-strikethrough-rounded"
      :class="{ 'is-active': isStrikethrough }"
      @click.stop.prevent="handleToggleStrikethrough"
      @mousedown.stop.prevent
    />
  </div>
</template>
