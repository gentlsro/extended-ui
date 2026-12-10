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
  stackLabel: true,
  errorTakesSpace: true,
  minHeight: '120px',
  ui: () => ({
    inputClass: () => 'p-0!',
  }),
})

const emits = defineEmits<IWysiwygEmits>()

const { el, getFieldProps } = useFieldUtils({ props })

const model = defineModel()

const fieldProps = getFieldProps(props)

const isDrawerOpen = ref(false)

defineExpose({
  focus: () => {
    el.value?.focus()
  },
})
</script>

<template>
  <Field v-bind="fieldProps">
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
      ref="el"
      v-bind="wysiwygProps"
      v-model="model"
      :ui="{
        contentClass: () => `relative [&_.tiptap]:grow [&_.tiptap]:p-2 [&_.tiptap]:rounded-custom [&_.tiptap]:rounded-custom`,
        contentStyle: () => ({ minHeight }),
      }"
      @update:model-value="emits('update:modelValue', $event)"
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
          class="flex flex-col flex-grow overflow-auto bg-slate-100 dark:bg-dark-950 p-1 rounded-custom mx-1"
        >
          <Wysiwyg
            v-bind="wysiwygProps"
            v-model="model"
            class="grow"
            :ui="{
              containerClass: ({ defaults }) => `${defaults.all} grow overflow-auto`,
              contentClass: ({ defaults }) => `${defaults.all} grow [&_.tiptap]:bg-white [&_.tiptap]:dark:bg-black`,
            }"
            @update:model-value="emits('update:modelValue', $event)"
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
