<script setup lang="ts">
import { useWysiwygStore } from '../../stores/wysiwyg.store'

const { editor } = useWysiwygStore()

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
  <div class="flex gap-px">
    <WysiwygCommandBtn
      icon="i-material-symbols:format-list-bulleted-rounded"
      :label="$t('wysiwyg.commands.bulletList')"
      shortcut="mod+shift+8"
      :active="!!isBulletedList"
      @click.stop.prevent="handleToggleBullettedList"
    />

    <WysiwygCommandBtn
      icon="i-material-symbols:format-list-numbered-rounded"
      :label="$t('wysiwyg.commands.orderedList')"
      shortcut="mod+shift+7"
      :active="!!isNumberedList"
      @click.stop.prevent="handleToggleNumberedList"
    />

    <WysiwygCommandBtn
      icon="i-lucide:square-check-big"
      :label="$t('wysiwyg.commands.taskList')"
      shortcut="mod+shift+9"
      :active="!!isTaskList"
      @click.stop.prevent="handleToggleTaskList"
    />
  </div>
</template>
