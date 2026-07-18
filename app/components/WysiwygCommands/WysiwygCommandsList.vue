<script setup lang="ts">
// Store
import { useWysiwygStore } from '../../stores/wysiwyg.store'

// Store
const { editor, commandBtnProps } = useWysiwygStore()

// Layout
const isBulletedList = computed(() => editor.value?.isActive('bulletList'))
const isNumberedList = computed(() => editor.value?.isActive('orderedList'))
const isTaskList = computed(() => editor.value?.isActive('taskList'))

function handleToggleBullettedList() {
  editor.value?.chain().focus().toggleBulletList().run()
}

function handleToggleNumberedList() {
  editor.value?.chain().focus().toggleOrderedList().run()
}

function handleToggleTaskList() {
  editor.value?.chain().focus().toggleTaskList().run()
}
</script>

<template>
  <div flex="~ gap-px">
    <!-- Bullet list -->
    <Btn
      icon="i-material-symbols:format-list-bulleted-rounded"
      v-bind="commandBtnProps"
      :class="{ 'is-active': isBulletedList }"
      @click.stop.prevent="handleToggleBullettedList"
      @mousedown.stop.prevent
    />

    <!-- Numbered list -->
    <Btn
      icon="i-material-symbols:format-list-numbered-rounded"
      v-bind="commandBtnProps"
      :class="{ 'is-active': isNumberedList }"
      @click.stop.prevent="handleToggleNumberedList"
      @mousedown.stop.prevent
    />

    <!-- Task list -->
    <Btn
      icon="i-tabler:checkbox"
      v-bind="commandBtnProps"
      :class="{ 'is-active': isTaskList }"
      @click.stop.prevent="handleToggleTaskList"
      @mousedown.stop.prevent
    />
  </div>
</template>
