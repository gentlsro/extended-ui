<script setup lang="ts">
import { handleFileInsert } from '../../functions/insert-file'
import { insertFileElements } from '../../functions/insert-file-elements'

import { useWysiwygStore } from '../../stores/wysiwyg.store'

const store = useWysiwygStore()
const { files: storeFiles, commandBtnProps } = store

const { formatBytes } = useNumber()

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
      class="h-auto w-200"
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
          class="max-w-100"
          :label="$t('wysiwyg.useUploadedFile')"
        >
          <template #item="{ item }">
            <div
              class="flex flex-col py-1"
            >
              <span>{{ item.name }}</span>
              <span class="text-caption">{{ formatBytes(item.size) }}</span>
            </div>
          </template>
        </Selector>

        <div class="separator">
          <div class="h-px bg-ca" />
          <span class="text-caption">{{ $t('queryBuilder.or') }}</span>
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
  margin-block: calc(var(--spacing) * 2);
  display: grid;
  align-items: center;
  gap: calc(var(--spacing) * 3);

  grid-template-columns: 1fr auto 1fr;
}
</style>
