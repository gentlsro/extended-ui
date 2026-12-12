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
    insertFileElements({
      files: selectedFiles.value,
      getStore: () => store,
    })
  }

  if (files.value.length) {
    const _files = files.value.map(({ file }) => file)

    handleFileInsert({
      files: _files,
      getStore: () => store,
    })
  }

  $hide()
}

function handleHide() {
  files.value = []
  selectedFiles.value = []
}
</script>

<template>
  <Dialog
    class="h-auto w-200"
    no-transition
    :title="$t('general.uploadFile', 2)"
    @hide="handleHide"
  >
    <template #trigger="{ props: triggerProps }">
      <Btn
        icon="i-material-symbols:attachment"
        :tooltip="{ label: $t('wysiwyg.commands.file'), props: { placement: 'top', delay: [400, 0] } }"
        v-bind="{ ...commandBtnProps, ...triggerProps }"
        @click.stop.prevent
        @mousedown.stop.prevent
      />
    </template>

    <Form
      :ui="{
        controls: 'pt-2',
        content: 'bg-surface rounded-custom',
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
        <template #option="{ item }">
          <div
            class="flex flex-col py-1"
          >
            <span>{{ item.ref.name }}</span>
            <span class="text-sm tracking-wide text-ca">{{ formatBytes(item.ref.size) }}</span>
          </div>
        </template>
      </Selector>

      <div class="separator">
        <div class="h-px bg-ca" />
        <span class="text-sm tracking-wide text-ca">{{ $t('queryBuilder.or') }}</span>
        <div class="h-px bg-ca" />
      </div>

      <FileInput
        v-model="files"
        multi
      />
    </Form>
  </Dialog>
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
