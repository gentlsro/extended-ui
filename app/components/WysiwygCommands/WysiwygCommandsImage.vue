<script setup lang="ts">
import { insertFileImageElement } from '../../functions/insert-file-image'

import { useWysiwygStore } from '../../stores/wysiwyg.store'

const store = useWysiwygStore()
const { files: storeFiles, modifiers, commandBtnProps } = store

const imageFiles = computed(() => {
  return storeFiles.value?.filter(file => file.type?.startsWith('image')) ?? []
})

async function handleAddImage(files: FileModel[]) {
  const img = files[0]

  if (!img) {
    return
  }

  const {
    onImageInsert = insertFileImageElement,
  } = modifiers.value ?? {}

  onImageInsert({
    img,
    getStore: () => store,
  })
  $hide()
}
</script>

<template>
  <div class="flex">
    <Dialog
      :title="$t('wysiwyg.addImage')"
      class="h-auto w-200"
      no-transition
    >
      <template #trigger="{ props: triggerProps }">
        <Btn
          icon="i-lucide:image"
          :tooltip="{ label: $t('wysiwyg.commands.image'), props: { placement: 'top', delay: [400, 0] } }"
          v-bind="{ ...commandBtnProps, ...triggerProps }"
          @mousedown.stop.prevent
        />
      </template>

      <template v-if="imageFiles.length">
        <Section
          :title="$t('wysiwyg.selectImage')"
          :subtitle="$t('wysiwyg.selectImageSubtitle')"
        >
          <div class="img-select-grid">
            <FilePreview
              v-for="(file, idx) in imageFiles"
              :key="idx"
              :file
              class="bg-surface cursor-pointer"
              no-download-button
              @click.stop.prevent="handleAddImage([file as FileModel])"
            />
          </div>
        </Section>

        <div class="separator my-2">
          <div class="px-2 bg-white dark:bg-black z-1 rounded-custom">
            <div class="text-sm tracking-wide text-ca uppercase">
              {{ $t('queryBuilder.or') }}
            </div>
          </div>
        </div>
      </template>

      <Section
        :title="$t('wysiwyg.uploadNewImage')"
      >
        <FileInput
          accept="image/*"
          class="w-80"
          @files-added="handleAddImage"
        />
      </Section>
    </Dialog>
  </div>
</template>

<style lang="scss" scoped>
.img-select-grid {
  grid-column: 1 / -1;
  display: grid;
  gap: calc(var(--spacing) * 2);

  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
}

.separator {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;

  &::before {
    position: absolute;
    top: calc(1 / 2 * 100%);
    right: 0px;
    left: 0px;
    --tw-translate-y: calc(calc(1 / 2 * 100%) * -1);
    translate: var(--tw-translate-x) var(--tw-translate-y);
    border-bottom-style: solid;
    border-bottom-width: 1px;
    border-color: light-dark(rgb(var(--color-border-rgb, 212 212 212)), rgb(var(--color-border-rgb, 82 82 82)));
    --tw-content: '';
    content: var(--tw-content);
  }
}
</style>
