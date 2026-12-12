<script setup lang="ts">
import type { IFieldProps } from '#layers/ui/app/components/Field/types/field-props.type'
import type { IWysiwygEmits } from '../types/wysiwyg-emits.type'
import type { IWysiwygProps } from '../types/wysiwyg-props.type'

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

defineExpose({
  focus,
  isTouched: () => touched.value,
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
        contentClass: () => `relative [&_.tiptap]:grow [&_.tiptap]:p-2 [&_.tiptap]:rounded-custom [&_.tiptap]:rounded-custom`,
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
        class="absolute! top-1 right-1 bg-white dark:bg-black border border-ca"
        size="xs"
        @click="isDrawerOpen = !isDrawerOpen"
      />

      <Drawer
        v-model="isDrawerOpen"
        side="right"
        :title="fieldProps.label"
        v-bind="drawerProps"
      >
        <div
          class="flex flex-col flex-grow overflow-auto bg-surface-muted p-1 rounded-custom mx-1"
        >
          <Wysiwyg
            v-bind="wysiwygProps"
            v-model="model"
            :readonly="isReadonly"
            class="grow"
            :ui="{
              containerClass: ({ defaults }) => `${defaults.all} grow overflow-auto`,
              contentClass: ({ defaults }) => `${defaults.all} grow [&_.tiptap]:bg-white [&_.tiptap]:dark:bg-black`,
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
