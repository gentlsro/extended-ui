<script setup lang="ts">
import { nodeViewProps, NodeViewWrapper } from '@tiptap/vue-3'

import type Menu from '#layers/ui/app/components/Menu/Menu.vue'

type ILanguage = {
  id: string
  name: string
  aliases?: string[]
}

const props = defineProps(nodeViewProps)

const PLAIN_TEXT_ID = 'plaintext'

// Content: tiptap's `NodeViewContent` hands its element to the node view from Options API `inject`/`mounted`,
// which this app compiles out. The `<code>` is handed over during setup instead, before ProseMirror reads
// the node view's content DOM (also when the editor is created from a `mounted` hook), and attached on mount
const codeEl = document.createElement('code')
const preEl = useTemplateRef<HTMLPreElement>('preEl')

inject<(el: HTMLElement) => void>('nodeViewContentRef')?.(codeEl)
onMounted(() => preEl.value?.append(codeEl))

const menuEl = useTemplateRef<InstanceType<typeof Menu>>('menuEl')
const shikiLanguages = shallowRef<ILanguage[]>([])

const isEditable = computed(() => props.editor.isEditable)
const language = computed(() => props.node.attrs.language as string | null)

const languages = computed<ILanguage[]>(() => {
  return [
    { id: PLAIN_TEXT_ID, name: $t('wysiwyg.codeBlock.plainText') },
    ...shikiLanguages.value,
  ]
})

// The stored language may be an alias (`ts` from a markdown fence)
const languageItem = computed(() => {
  if (!language.value) {
    return languages.value[0]
  }

  return shikiLanguages.value.find(item => {
    return item.id === language.value || item.aliases?.includes(language.value!)
  })
})

const languageName = computed(() => languageItem.value?.name ?? language.value)

// Same (lazy) module the highlighter loads the languages from
async function loadLanguages() {
  const { bundledLanguagesInfo } = await import('shiki/langs')

  shikiLanguages.value = bundledLanguagesInfo.map(({ id, name, aliases }) => ({ id, name, aliases }))
}

function handleSelectLanguage(id: string) {
  props.updateAttributes({ language: id === PLAIN_TEXT_ID ? null : id })
  menuEl.value?.hide()
}

onMounted(loadLanguages)
</script>

<template>
  <NodeViewWrapper class="wysiwyg-code-block">
    <div
      class="wysiwyg-code-block__header"
      contenteditable="false"
    >
      <Menu
        v-if="isEditable"
        ref="menuEl"
        :no-arrow="false"
        placement="bottom-start"
        class="w-60"
      >
        <template #trigger="{ props: triggerProps }">
          <Btn
            class="wysiwyg-code-block__language-picker"
            :label="languageName"
            size="xs"
            no-uppercase
            no-bold
            @mousedown.stop.prevent
            v-bind="triggerProps"
          >
            <div class="i-flowbite:chevron-right-outline rotate-90 h-3 w-3" />
          </Btn>
        </template>

        <List
          :items="languages"
          :selection="languageItem?.id"
          item-key="id"
          item-label="name"
          :selection-config="{ enabled: true }"
          :search-config="{ inputProps: { size: 'sm', placeholder: $t('wysiwyg.codeBlock.selectLanguage') } }"
          class="max-h-80"
          @select:item="handleSelectLanguage($event.id)"
        />
      </Menu>

      <span
        v-else
        class="wysiwyg-code-block__language"
      >
        {{ languageName }}
      </span>

      <CopyBtn
        class="wysiwyg-code-block__copy"
        :model-value="node.textContent"
        size="xs"
        no-text
        @mousedown.stop.prevent
      />
    </div>

    <pre ref="preEl" />
  </NodeViewWrapper>
</template>
