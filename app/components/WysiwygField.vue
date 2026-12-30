<script setup lang="ts">
import type { IFieldProps } from '#layers/ui/app/components/Field/types/field-props.type'
import type { IWysiwygEmits } from '../types/wysiwyg-emits.type'
import type { IWysiwygProps } from '../types/wysiwyg-props.type'

import { moveImageUploads } from '../functions/wysiwyg-image-uploads'
import { useFieldUtils } from '#layers/ui/app/components/Field/functions/useFieldUtils'

type IProps = IFieldProps & {
  wysiwygProps?: IWysiwygProps
  withDrawer?: boolean
  minHeight?: string

  /**
   * Props for the drawer
   */
  drawerProps?: IDrawerProps
}

const props = withDefaults(defineProps<IProps>(), {
  required: undefined,
  stackLabel: true,
  errorTakesSpace: true,
  minHeight: '120px',
  ui: () => ({ control: 'p-0!' }),
})

const emits = defineEmits<IWysiwygEmits>()

const { getFieldProps } = useFieldUtils()
const editor = useTemplateRef('editor')
const drawerEditor = useTemplateRef('drawerEditor')
const touched = ref(false)
const isReadonly = computed(() => !!(props.disabled || props.readonly || props.wysiwygProps?.readonly))

function focus() {
  if (!isReadonly.value) {
    editor.value?.focus()
  }
}

function handleFocus(event: FocusEvent) {
  if (!isReadonly.value && event.target instanceof HTMLElement && event.target.isContentEditable) {
    touched.value = true
  }
}

const model = defineModel()

const fieldProps = getFieldProps(props)

const isDrawerOpen = ref(false)

// The drawer's editor is still there: its uploads go on in the field
watch(isDrawerOpen, isOpen => {
  if (!isOpen && editor.value && drawerEditor.value) {
    moveImageUploads(drawerEditor.value.getStore, editor.value.getStore)
  }
}, { flush: 'sync' })

defineExpose({
  focus,
  isTouched: () => touched.value,
  /** See `Wysiwyg`: resolves with `false` when an image failed to upload */
  waitForUploads: async () => {
    const results = await Promise.all([
      editor.value?.waitForUploads(),
      drawerEditor.value?.waitForUploads(),
    ])

    // (a drawer closed meanwhile left its uploads to the field)
    return !results.includes(false) && await editor.value?.waitForUploads() !== false
  },
})
</script>

<template>
  <Field
    v-bind="fieldProps"
    @focus="focus"
  >
    <template
      v-if="$slots.label"
      #label="labelProps"
    >
      <slot
        name="label"
        v-bind="labelProps"
      />
    </template>

    <template
      v-if="$slots.prepend"
      #prepend
    >
      <slot name="prepend" />
    </template>

    <Wysiwyg
      ref="editor"
      v-bind="wysiwygProps"
      v-model="model"
      :readonly="isReadonly"
      :ui="{
        contentClass: () => `relative [&_.tiptap]:grow [&_.tiptap]:p-2 [&_.tiptap]:rounded-custom ${withDrawer ? '[&_.tiptap]:pr-9' : ''}`,
        contentStyle: () => ({ minHeight }),
      }"
      @focusin="handleFocus"
      @update:files="emits('update:files', $event)"
      @blur="emits('blur')"
      @submit="emits('submit', $event)"
    >
      <template
        v-if="$slots.sink"
        #sink
      >
        <slot name="sink" />
      </template>
    </Wysiwyg>

    <template
      v-if="$slots.append"
      #append
    >
      <slot name="append" />
    </template>

    <template
      v-if="$slots.hint"
      #hint
    >
      <slot name="hint" />
    </template>

    <template v-if="withDrawer">
      <Btn
        icon="i-material-symbols:expand-content-rounded"
        class="absolute! top-1.5 right-1.5 bg-surface text-muted hover:text-ink"
        size="xs"
        :aria-label="$t('general.expand')"
        @click="isDrawerOpen = !isDrawerOpen"
      />

      <Drawer
        v-model="isDrawerOpen"
        side="right"
        :title="fieldProps.label"
        v-bind="drawerProps"
      >
        <div
          class="flex min-h-0 grow flex-col p-3"
        >
          <Wysiwyg
            ref="drawerEditor"
            v-bind="wysiwygProps"
            v-model="model"
            :readonly="isReadonly"
            class="grow"
            :ui="{
              containerClass: ({ defaults }) => `${defaults.all} min-h-0 grow overflow-auto rounded-custom border border-field-border bg-surface transition-colors hover:border-field-border-hover focus-within:border-primary-ink focus-within:ring-3 focus-within:ring-focus-halo`,
              contentClass: ({ defaults }) => `${defaults.base} grow [&_.tiptap]:grow [&_.tiptap]:p-3`,
            }"
            @focusin="handleFocus"
            @update:files="emits('update:files', $event)"
            @blur="emits('blur')"
            @submit="emits('submit', $event)"
          >
            <template
              v-if="$slots.sink"
              #sink
            >
              <slot name="sink" />
            </template>
          </Wysiwyg>
        </div>
      </Drawer>
    </template>
  </Field>
</template>
