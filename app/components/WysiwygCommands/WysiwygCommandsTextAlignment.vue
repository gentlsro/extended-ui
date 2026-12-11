<script setup lang="ts">
import { useWysiwygStore } from '../../stores/wysiwyg.store'

const { editor, commandBtnProps } = useWysiwygStore()

const ALIGNMENTS = [
  {
    id: 'left',
    icon: 'i-material-symbols:format-align-left-rounded',
    label: 'alignLeft',
    shortcut: 'mod+shift+l',
  },
  {
    id: 'center',
    icon: 'i-material-symbols:format-align-center-rounded',
    label: 'alignCenter',
    shortcut: 'mod+shift+e',
  },
  {
    id: 'right',
    icon: 'i-material-symbols:format-align-right-rounded',
    label: 'alignRight',
    shortcut: 'mod+shift+r',
  },
  {
    id: 'justify',
    icon: 'i-material-symbols:format-align-justify-rounded',
    label: 'alignJustify',
    shortcut: 'mod+shift+j',
  },
] as const

// One button for the four alignments: it shows the current one and opens the others
const current = computed(() => {
  return ALIGNMENTS.find(alignment => editor.value?.isActive({ textAlign: alignment.id })) ?? ALIGNMENTS[0]
})

function handleTextAlign(align: string) {
  editor.value?.chain().focus().setTextAlign(align).run()
}
</script>

<template>
  <Menu
    :ui="{ content: 'p-1' }"
    :no-arrow="false"
    placement="top"
  >
    <template #trigger="{ props: triggerProps }">
      <Btn
        v-bind="{ ...commandBtnProps, ...triggerProps }"
        :icon="current.icon"
        :tooltip="{ label: $t('wysiwyg.commands.alignment'), props: { placement: 'top', delay: [400, 0] } }"
        @click.stop.prevent
        @mousedown.stop.prevent
      />
    </template>

    <div class="flex gap-px">
      <WysiwygCommandBtn
        v-for="alignment in ALIGNMENTS"
        :key="alignment.id"
        :icon="alignment.icon"
        :label="$t(`wysiwyg.commands.${alignment.label}`)"
        :shortcut="alignment.shortcut"
        :active="current.id === alignment.id"
        @click.stop.prevent="handleTextAlign(alignment.id)"
      />
    </div>
  </Menu>
</template>
