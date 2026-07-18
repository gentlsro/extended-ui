<script setup lang="ts">
// Functions
import { insertFileImageElement } from '../../functions/insert-file-image'

// Store
import { useWysiwygStore } from '../../stores/wysiwyg.store'

// Store
const store = useWysiwygStore()
const { files: storeFiles, modifiers, commandBtnProps } = store

// Layout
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

  onImageInsert({ img, getStore: () => store })
  $hide()
}
</script>

<template>
  <div flex="~">
    <Btn
      icon="i-ion:image-outline"
      v-bind="commandBtnProps"
      @mousedown.stop.prevent
    >
      <Dialog
        :title="$t('wysiwyg.addImage')"
        h="auto"
        w="200"
        no-transition
      >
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
                bg="white dark:dark-950"
                no-download-button
                cursor="pointer"
                @click.stop.prevent="handleAddImage([file as FileModel])"
              />
            </div>
          </Section>

          <div class="separator m-y-2">
            <div class="p-x-2 bg-white dark:bg-black z-1 rounded-custom">
              <div class="text-caption uppercase">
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
            w="80"
            @files-added="handleAddImage"
          />
        </Section>
      </Dialog>
    </Btn>
  </div>
</template>

<style lang="scss" scoped>
.img-select-grid {
  @apply col-span-full grid gap-2;

  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
}

.separator {
  @apply relative flex flex-center;

  &::before {
    @apply absolute left-0 top-1/2 -translate-y-1/2 right-0 content-empty border-b-1 border-ca;
  }
}
</style>
