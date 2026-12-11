<script setup lang="ts">
import { useWysiwygStore } from '../../stores/wysiwyg.store'

const { editor } = useWysiwygStore()

const isBold = computed(() => editor.value?.isActive('bold'))
const isItalic = computed(() => editor.value?.isActive('italic'))
const isUnderline = computed(() => editor.value?.isActive('underline'))
const isStrikethrough = computed(() => editor.value?.isActive('strike'))
const isCode = computed(() => editor.value?.isActive('code'))

function handleToggleBold() {
  editor.value?.chain().focus().toggleBold().run()
}

function handleToggleUnderline() {
  editor.value?.chain().focus().toggleUnderline().run()
}

function handleToggleItalic() {
  editor.value?.chain().focus().toggleItalic().run()
}

function handleToggleCode() {
  editor.value?.chain().focus().toggleCode().run()
}

function handleClearFormatting() {
  editor.value?.chain().focus().unsetAllMarks().run()
}

function handleToggleStrikethrough() {
  editor.value?.chain().focus().toggleStrike().run()
}
</script>

<template>
  <div class="flex gap-px">
    <WysiwygCommandBtn
      icon="i-ant-design:bold-outlined"
      :label="$t('wysiwyg.commands.bold')"
      shortcut="mod+b"
      :active="!!isBold"
      @click.stop.prevent="handleToggleBold"
    />

    <WysiwygCommandBtn
      icon="i-material-symbols:format-italic-rounded !w-4.5 !h-4.5"
      :label="$t('wysiwyg.commands.italic')"
      shortcut="mod+i"
      :active="!!isItalic"
      @click.stop.prevent="handleToggleItalic"
    />

    <WysiwygCommandBtn
      icon="i-bi:type-underline !w-4.5 !h-4.5"
      :label="$t('wysiwyg.commands.underline')"
      shortcut="mod+u"
      :active="!!isUnderline"
      @click.stop.prevent="handleToggleUnderline"
    />

    <WysiwygCommandBtn
      icon="i-material-symbols:format-strikethrough-rounded"
      :label="$t('wysiwyg.commands.strike')"
      shortcut="mod+shift+s"
      :active="!!isStrikethrough"
      @click.stop.prevent="handleToggleStrikethrough"
    />

    <WysiwygCommandBtn
      icon="i-lucide:code"
      :label="$t('wysiwyg.commands.code')"
      shortcut="mod+e"
      :active="!!isCode"
      @click.stop.prevent="handleToggleCode"
    />

    <WysiwygCommandBtn
      icon="i-lucide:remove-formatting"
      :label="$t('wysiwyg.commands.clearFormatting')"
      @click.stop.prevent="handleClearFormatting"
    />
  </div>
</template>
