<script setup lang="ts">
// Types
import type { Selection } from '@tiptap/pm/state'
import type { Level } from '@tiptap/extension-heading'

import { useWysiwygStore } from '../../stores/wysiwyg.store'

// Store
const { editor, commandBtnProps } = useWysiwygStore()

// Layout
const fontSize = ref(14)
const lineHeight = ref<number | undefined>()
const currentSelection = ref<Selection>()
const fontSizeInputEl = useTemplateRef('fontSizeInputEl')

// Line height presets for easy selection
const lineHeightPresets = [
  { label: '1', value: '1' },
  { label: '1.15', value: '1.15' },
  { label: '1.5', value: '1.5' },
  { label: '2', value: '2' },
  { label: '2.5', value: '2.5' },
  { label: '3', value: '3' },
]

function isActive(level?: number) {
  return editor.value?.isActive('heading', { ...(level && { level }) })
}

const headings = computed(() => {
  return [
    // Paragraph
    // {
    //   label: 'Paragraph',
    //   icon: 'i-mi:text',
    //   isActive: !isActive(),
    // },

    // H1
    {
      label: 'H1',
      icon: 'i-lucide:heading-1',
      isActive: isActive(1),
      level: 1 as Level,
    },

    // H2
    {
      label: 'H2',
      icon: 'i-lucide:heading-2',
      isActive: isActive(2),
      level: 2 as Level,
    },

    // H3
    {
      label: 'H3',
      icon: 'i-lucide:heading-3',
      isActive: isActive(3),
      level: 3 as Level,
    },

    // H4
    {
      label: 'H4',
      icon: 'i-lucide:heading-4',
      isActive: isActive(4),
      level: 4 as Level,
    },

    // H5
    {
      label: 'H5',
      icon: 'i-lucide:heading-5',
      isActive: isActive(5),
      level: 5 as Level,
    },

    // H6
    {
      label: 'H6',
      icon: 'i-lucide:heading-6',
      isActive: isActive(6),
      level: 6 as Level,
    },
  ]
})

const isParagraphActive = computed(() => {
  return !isActive()
})

const btnProps = computed(() => {
  const activeText = headings.value.find(heading => heading.isActive)

  if (activeText) {
    return {
      icon: activeText.icon,
      class: 'is-active',
    }
  }

  return {
    icon: 'i-mi:text',
  }
})

function handleSetHeading(level: Level) {
  editor.value
    ?.chain()
    .focus()
    .setHeading({ level })
    .run()

  $hide()
}

function handleSetParagraph() {
  editor.value?.chain().focus().setParagraph().run()
}

function handleBeforeShow() {
  currentSelection.value = editor.value?.state.selection
  fontSize.value = Number(stringToFloat(editor.value?.getAttributes('textStyle').fontSize ?? '14'))

  // Get current line height
  const currentLineHeight = editor.value?.getAttributes('textStyle').lineHeight
  lineHeight.value = currentLineHeight ? Number(currentLineHeight) : undefined
}

function handleSetFontSize() {
  editor.value
    ?.chain()
    .focus()
    .setTextSelection(currentSelection.value!)
    .setFontSize(`${fontSize.value}px`)
    .run()

  requestAnimationFrame(() => {
    fontSizeInputEl.value?.focus()
  })
}

function handleReset() {
  fontSize.value = 14
  editor.value?.chain().focus().unsetFontSize().run()
}

function isLineHeightActive(value: string) {
  return lineHeight.value === Number(value)
}

function handleSetLineHeight(value: string) {
  editor.value
    ?.chain()
    .focus()
    .setTextSelection(currentSelection.value!)
    .setLineHeight(value)
    .run()

  lineHeight.value = Number(value)
}

function handleResetLineHeight() {
  editor.value?.chain().focus().unsetLineHeight().run()
  lineHeight.value = undefined
}
</script>

<template>
  <div flex="~ gap-x-1">
    <Btn
      v-bind="commandBtnProps"
      :icon="btnProps.icon"
      color="ca"
      class="!gap-x-0 !p-l-1"
      :class="btnProps.class"
    >
      <div class="i-flowbite:chevron-right-outline rotate-90 h-4 w-4" />

      <Menu
        :ui="{ contentClass: ({ defaults }) => `${defaults.base} p-2 gap-3` }"
        :no-arrow="false"
        placement="bottom-start"
        @before-show="handleBeforeShow"
      >
        <!-- Headings -->
        <div
          flex="~ col gap-px"
          p="1"
        >
          <span
            font="rem-14 semibold"
            p="l-2px"
          >
            {{ $t('wysiwyg.headings') }}
          </span>

          <div flex="~ items-center gap-1">
            <Btn
              v-for="heading in headings"
              :key="heading.label"
              v-bind="commandBtnProps"
              :icon="heading.icon"
              :class="{ 'is-active': heading.isActive }"
              @click.stop.prevent="handleSetHeading(heading.level)"
              @mousedown.stop.prevent
            />
          </div>
        </div>

        <!-- Paragraph -->
        <div flex="~ col">
          <span
            font="rem-14 semibold"
            p="l-2px"
          >
            {{ $t('wysiwyg.paragraph') }}
          </span>

          <div flex="~ items-center gap-1">
            <Btn
              v-bind="commandBtnProps"
              icon="i-mi:text"
              m="t-2px"
              :class="{ 'is-active': !isActive() }"
              @click.stop.prevent="handleSetParagraph"
              @mousedown.stop.prevent
            />

            <NumberInput
              ref="fontSizeInputEl"
              v-model="fontSize"
              size="sm"
              w="22"
              no-border
              :readonly="isActive()"
              :ui="{
                inputContainerClass: () => '',
                inputClass: () => isParagraphActive ? '!font-rem-12 font-mono leading-none !p-t-1 !p-b-0' : '!font-rem-12 font-mono leading-none !p-t-1 !p-b-0 disabled',
              }"
              @update:model-value="handleSetFontSize"
            >
              <template
                v-if="isParagraphActive"
                #append
              >
                <span
                  font="rem-12"
                  text="caption"
                >
                  px
                </span>
              </template>
            </NumberInput>

            <!-- Reset -->
            <Btn
              size="xm"
              :label="$t('general.reset')"
              color="negative"
              :disabled="isActive()"
              disalbe-style="flat"
              @click.stop.prevent="handleReset"
            />
          </div>
        </div>

        <!-- Line Height -->
        <div flex="~ col gap-px">
          <span
            font="rem-14 semibold"
            p="l-2px"
          >
            {{ $t('wysiwyg.lineHeight') }}
          </span>

          <div flex="~ items-center gap-1">
            <Btn
              v-for="preset in lineHeightPresets"
              :key="preset.value"
              v-bind="commandBtnProps"
              :label="preset.label"
              :class="{ 'is-active': isLineHeightActive(preset.value) }"
              @click.stop.prevent="handleSetLineHeight(preset.value)"
              @mousedown.stop.prevent
            />

            <!-- Reset -->
            <Btn
              size="xm"
              :label="$t('general.reset')"
              color="negative"
              @click.stop.prevent="handleResetLineHeight"
            />
          </div>
        </div>
      </Menu>
    </Btn>
  </div>
</template>

<style lang="scss" scoped>
.is-active {
  @apply color-secondary dark:color-secondary;
}
</style>
