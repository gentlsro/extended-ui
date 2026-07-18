<script setup lang="ts">
// Functions
import { handleFileInsert } from '../../functions/insert-file'
import { insertFileElements } from '../../functions/insert-file-elements'

// Store
import { useWysiwygStore } from '../../stores/wysiwyg.store'

// Store
const store = useWysiwygStore()
const { files: storeFiles, commandBtnProps } = store

// Utils
const { formatBytes } = useNumber()

// Layout
const files = ref<FileModel[]>([])
const selectedFiles = ref<IFile[]>([])

function handleSubmit() {
  if (selectedFiles.value.length) {
    insertFileElements({ files: selectedFiles.value, getStore: () => store })
  }

  if (files.value.length) {
    const _files = files.value.map(({ file }) => file)

    handleFileInsert({ files: _files, getStore: () => store })
  }

  $hide()
}

function handleHide() {
  files.value = []
  selectedFiles.value = []
}
</script>

<template>
  <Btn
    icon="i-material-symbols:attachment"
    v-bind="commandBtnProps"
    @click.stop.prevent
    @mousedown.stop.prevent
  >
    <Dialog
      h="auto"
      w="200"
      no-transition
      :title="$t('general.uploadFile', 2)"
      @hide="handleHide"
    >
      <Form
        :ui="{
          controlsClass: ({ defaults }) => `${defaults.base} p-t-2`,
          contentClass: ({ defaults }) => `${defaults.all} bg-white dark:bg-dark-950 rounded-custom`,
        }"
        :focus-first-input="false"
        @submit="handleSubmit"
      >
        <Selector
          v-model="selectedFiles"
          multi
          :options="storeFiles ?? []"
          option-label="name"
          max-w="100"
          :label="$t('wysiwyg.useUploadedFile')"
        >
          <template #item="{ item }">
            <div
              flex="~ col"
              p="y-1"
            >
              <span>{{ item.name }}</span>
              <span text="caption">{{ formatBytes(item.size) }}</span>
            </div>
          </template>
        </Selector>

        <div class="separator">
          <div class="h-px bg-ca" />
          <span text="caption">{{ $t('queryBuilder.or') }}</span>
          <div class="h-px bg-ca" />
        </div>

        <FileInput
          v-model="files"
          multi
        />
      </Form>
    </Dialog>
  </Btn>
</template>

<style lang="scss" scoped>
.separator {
  @apply grid items-center gap-3 m-y-2;

  grid-template-columns: 1fr auto 1fr;
}
</style>
