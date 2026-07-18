<script setup lang="ts">
// Store
import { useWysiwygStore } from '../../stores/wysiwyg.store'

// Store
const { editor, commandBtnProps } = useWysiwygStore()

// Layout
const menuEl = useTemplateRef('menuEl')
const { model: selection, reset: posReset } = useRefReset({ from: 0, to: 0 })
const {
  model: link,
  reset: linkReset,
} = useRefReset({ url: '', text: '' })

function reset() {
  linkReset()
  posReset()
}

function getSelectedLinkData() {
  const state = editor.value?.state

  if (!state) {
    return
  }

  const { from, to } = state.selection

  let linkMark: any
  let linkText = ''

  // We look for the `mark` that is `link` to initialize the link `href` and `text`
  state.doc.nodesBetween(from - 1, to, node => {
    if (node.isText) {
      const mark = node.marks.find(mark => mark.type.name === 'link')

      if (mark) {
        linkMark = mark
        linkText = node.text ?? ''
      }
    }
  })

  // If there is no `mark` found (~ we don't extend a link), we use the text from the selection
  if (!linkText) {
    linkText = state.doc.textBetween(from, to) ?? ''
  }

  selection.value = { from, to: from + linkText.length }

  return {
    text: linkText,
    href: linkMark?.attrs.href ?? '',
  }
}

function createLink() {
  if (!editor.value) {
    return
  }

  const { text = '', href = '' } = getSelectedLinkData() ?? {}

  link.value.url = href
  link.value.text = text
}

function unlink() {
  editor.value?.chain().focus().unsetLink().run()
  menuEl.value?.hide()
}

function handleSubmit() {
  const isLink = editor.value?.isActive('link')
  const moveTo = selection.value.from + link.value.text.length + 1

  if (isLink) {
    // When updating an existing link, we need to:
    // 1. Extend the mark range to select the entire link
    // 2. Delete the selected content
    // 3. Insert new content with the link mark applied
    editor.value
      ?.chain()
      .focus()
      .extendMarkRange('link')
      .deleteSelection()
      .insertContent(`<a href="${link.value.url}">${link.value.text}</a>`)
      .run()
  } else {
    editor.value
      ?.chain()
      .focus()
      .insertContent(`<a href="${link.value.url}">${link.value.text}</a>&nbsp;`)
      .run()

    nextTick(() => {
      editor.value?.chain().focus().setTextSelection(moveTo).run()
    })
  }

  menuEl.value?.hide()
}
</script>

<template>
  <Btn
    icon="i-ph:link"
    v-bind="commandBtnProps"
    :class="{ 'is-active': editor?.isActive('link') }"
    @click.stop.prevent="createLink"
    @mousedown.stop.prevent
  >
    <Menu
      ref="menuEl"
      :no-arrow="false"
      w="100"
      @hide="reset"
    >
      <Form
        label-forced-visibility
        :submit-confirmation="false"
        no-shortcuts
        :ui="{ controlsClass: () => 'flex' }"
        :submit-btn-props="{ size: 'sm', noUppercase: true }"
        @submit="handleSubmit"
      >
        <template #controls-start>
          <!-- Cancel link -->
          <Btn
            v-if="editor?.isActive('link')"
            :label="$t('wysiwyg.cancelLink')"
            size="xm"
            color="negative"
            no-uppercase
            @click="unlink"
          />
        </template>

        <!-- Text -->
        <TextInput
          v-model="link.text"
          :label="$t('general.title', 0)"
          placeholder="Google"
          autofocus
          size="sm"
        />

        <!-- Url -->
        <TextArea
          v-model="link.url"
          :mask="{ mask: /^(?!.* ).*$/ }"
          :label="$t('general.link', 0)"
          placeholder="https://google.com"
          size="sm"
          :tooltip-props="{ placement: 'right' }"
        />
      </Form>
    </Menu>
  </Btn>
</template>
