<script setup lang="ts">
// Store
import { useWysiwygStore } from '../../stores/wysiwyg.store'

// Store
const { editor, commandBtnProps } = useWysiwygStore()

const textAlignment = computed(() => {
  return {
    left: editor.value?.isActive({ textAlign: 'left' }),
    center: editor.value?.isActive({ textAlign: 'center' }),
    right: editor.value?.isActive({ textAlign: 'right' }),
    justify: editor.value?.isActive({ textAlign: 'justify' }),
  }
})

function handleTextAlign(align: string) {
  editor.value?.chain().focus().setTextAlign(align).run()
}
</script>

<template>
  <div flex="~ gap-px">
    <!-- Left -->
    <Btn
      icon="i-material-symbols:format-align-left-rounded"
      v-bind="commandBtnProps"
      :class="{ 'is-active': textAlignment.left }"
      @click.stop.prevent="handleTextAlign('left')"
      @mousedown.stop.prevent
    />

    <!-- Center -->
    <Btn
      icon="i-material-symbols:format-align-center-rounded"
      v-bind="commandBtnProps"
      :class="{ 'is-active': textAlignment.center }"
      @click.stop.prevent="handleTextAlign('center')"
      @mousedown.stop.prevent
    />

    <!-- Right -->
    <Btn
      icon="i-material-symbols:format-align-right-rounded"
      v-bind="commandBtnProps"
      :class="{ 'is-active': textAlignment.right }"
      @click.stop.prevent="handleTextAlign('right')"
      @mousedown.stop.prevent
    />

    <!-- Justify -->
    <Btn
      icon="i-material-symbols:format-align-justify-rounded"
      v-bind="commandBtnProps"
      :class="{ 'is-active': textAlignment.justify }"
      @click.stop.prevent="handleTextAlign('justify')"
      @mousedown.stop.prevent
    />
  </div>
</template>
