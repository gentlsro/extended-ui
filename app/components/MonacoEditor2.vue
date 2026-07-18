<script setup lang="ts">
// Types
import type { IMonacoEditorProps } from '../types/monaco-editor-props.type'
import type { IMonacoEditorEmits } from '../types/monaco-editor-emits.type'

// Composables
import { useMonaco } from '../composables/useMonaco'

const props = defineProps<IMonacoEditorProps>()
const emits = defineEmits<IMonacoEditorEmits>()

const {
  el,
  isLoaded,
  workspace,
  monacoInstance,
  monacoEditor,
  monacoEditorModel,
} = useMonaco(props, emits)

defineExpose({
  getWorkspace: () => workspace.value,
  getMonacoInstance: () => monacoInstance.value,
  getMonacoEditor: () => monacoEditor.value,
  getMonacoEditorModel: () => monacoEditorModel.value,
})

function handleFocus() {
  monacoEditor.value?.focus()
}
</script>

<template>
  <div
    ref="el"
    class="monaco-editor"
    tabindex="0"
    :class="{ 'is-loaded': isLoaded }"
    @focus="handleFocus"
  >
    <LoaderBlock
      v-if="!isLoaded"
      size="lg"
    />
  </div>
</template>

<style scoped lang="scss">
.monaco-editor {
  @apply rounded-custom overflow-auto p-y-4;

  &:not(.is-loaded) {
    @apply flex flex-center grow;
  }
}
</style>
