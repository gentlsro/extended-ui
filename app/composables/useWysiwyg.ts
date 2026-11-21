import type { NonUndefined } from 'utility-types'
import { useEditor as useTiptapEditor } from '@tiptap/vue-3'
import type { EditorOptions } from '@tiptap/vue-3'

// Types
import type { IWysiwygProps } from '../types/wysiwyg-props.type'

// Store
import type { useWysiwygStore } from '../stores/wysiwyg.store'

// Extensions
import { starterKit } from '../extensions/starter-kit'
import { markdown } from '../extensions/markdown'
import { code } from '../extensions/code'
import { placeholder } from '../extensions/placeholder'
import { horizontalLine } from '../extensions/horizontal-line'
import { fontSize } from '../extensions/font-size'
import { textStyle } from '../extensions/text-style'
import { textAlignment } from '../extensions/text-alignment'
import { list } from '../extensions/list'
import { wysiwygLinkNode } from '../extensions/link'
import { submit } from '../extensions/submit'
import { fileHandler } from '../extensions/file-handler'
import { details } from '../extensions/details'
import { inlinePreset } from '../extensions/inline-preset'

// Functions
import {
  normalizeInlinePastedText,
  wysiwygContentToMentionText,
  wysiwygMentionTextToContent,
  wysiwygMentionTextToInlineContent,
} from '../functions/wysiwyg-mention-text'
import { getWysiwygHtmlWithMentionText } from '../functions/wysiwyg-mention-html'

// Nodes
import { fileNode } from '../nodes/file.node'
import { wysiwygCodeBlockNode } from '../nodes/code-block.node'
import { wysiwygImageNode } from '../nodes/image.node'
import { wysiwygMentionNode } from '../nodes/wysiwyg-mention.node'
import { wysiwygPreMentionNode } from '../nodes/wysiwyg-pre-mention.node'

export type IUseWysiwygPayload = IWysiwygProps & {
  model: Ref<any>
  getWysiwygStore: () => ReturnType<typeof useWysiwygStore>
  onSubmit?: () => void
  onBlur?: () => void
}

export function useWysiwyg(payload: IUseWysiwygPayload) {
  const contentType = computed(() => {
    if (payload?.contentType) {
      return payload.contentType as NonNullable<IWysiwygProps['contentType']>
    }

    return typeof payload?.model.value === 'string' ? 'html' : 'json'
  })

  // Mentions (the store is not available until the editor is created)
  function getMentions() {
    return payload.getWysiwygStore().mentions.value ?? []
  }

  function toEditorContent(value: any, mentions = getMentions()) {
    return contentType.value === 'text'
      ? wysiwygMentionTextToContent(String(value ?? ''), mentions)
      : value
  }

  const editorContentType = computed(() => {
    return contentType.value === 'text' ? 'json' : contentType.value
  })

  function getMentionExtensions() {
    return payload.mentions?.length
      ? [
          wysiwygMentionNode({ getWysiwygStore: () => payload.getWysiwygStore() }),
          wysiwygPreMentionNode(),
        ]
      : []
  }

  // Extensions
  const extensions = computed(() => {
    if (payload.preset === 'inline') {
      return [
        ...inlinePreset({
          singleLine: payload.singleLine,
          isMentionActive: () => !!payload.getWysiwygStore().mentionActive.value,
        }),
        ...(payload?.placeholder ? [placeholder(payload?.placeholder)] : []),
        ...getMentionExtensions(),
        ...(payload.onSubmit
          ? [submit({
              onSubmit: payload.onSubmit,
              submitOnEnter: payload.submitOnEnter,
              isMentionActive: () => !!payload.getWysiwygStore().mentionActive.value,
            })]
          : []),
        ...(payload?.extensions || []),
      ]
    }

    return [
      ...(contentType.value === 'markdown' ? [markdown()] : []),

      starterKit(),
      wysiwygLinkNode(),
      code(),
      wysiwygCodeBlockNode(),
      horizontalLine(),
      ...textStyle(),
      fontSize(),
      textAlignment(),
      ...list(),
      ...(payload?.placeholder ? [placeholder(payload?.placeholder)] : []),

      ...(payload?.image ? [wysiwygImageNode()] : []),

      // Mentions
      ...getMentionExtensions(),

      // Files
      ...(payload.allowFiles
        ? [fileHandler({ getStore: () => payload.getWysiwygStore() })]
        : []),
      fileNode(),

      // Submit
      ...(payload.onSubmit
        ? [submit({
            onSubmit: payload.onSubmit,
            submitOnEnter: payload.submitOnEnter,
            isMentionActive: () => !!payload.getWysiwygStore().mentionActive.value,
          })]
        : []),

      // Details
      ...details(),

      ...(payload?.extensions || []),
    ]
  })

  // Editor
  const editorProps = computed(() => {
    return {
      attributes: {
        autocomplete: 'off',
        autocorrect: 'off',
        autocapitalize: 'off',
      },
      handleClick: (view, pos, event) => {
        const target = event.target as HTMLElement
        const isCtrl = event.ctrlKey || event.metaKey

        // Handle link click with Ctrl/Cmd
        if (target.classList.contains('link') || target.closest('.link')) {
          const linkEl = target.classList.contains('link') ? target : target.closest('.link') as HTMLElement
          const href = linkEl?.getAttribute('href')

          if (isCtrl && href) {
            window.open(href, '_blank')

            return true
          }
        }

        return false
      },

      // The inline preset takes plain text only, with mentions parsed from it
      ...(payload.preset === 'inline' && {
        handlePaste: (_view, event) => {
          const text = event.clipboardData?.getData('text/plain')
          const { editor } = payload.getWysiwygStore()

          if (!text || !editor.value) {
            return false
          }

          const normalizedText = normalizeInlinePastedText(text, { singleLine: payload.singleLine })

          // Nothing left to insert (e.g. only line breaks into a single line): keep the selection
          if (!normalizedText) {
            return true
          }

          return editor.value.commands.insertContent(wysiwygMentionTextToInlineContent(normalizedText, getMentions()))
        },
      }),
    } as EditorOptions['editorProps']
  })

  // The last value this editor emitted: its parent's prop may not reflect it yet (e.g. when unmounting)
  let lastEmitted: unknown

  // Save-on-blur editors also save when they close; registered before the editor so it is not destroyed yet
  onBeforeUnmount(() => {
    if (payload.emitOnBlur && editor.value && !editor.value.isDestroyed) {
      updateModel(editor.value)
    }
  })

  // The model can change before Tiptap creates the editor. The watcher cannot apply those changes yet,
  // so retain the initial value to detect them in onCreate.
  const initialValue = payload?.model.value

  const editor = useTiptapEditor({
    content: toEditorContent(initialValue, payload.mentions ?? []),
    extensions: extensions.value,
    editorProps: editorProps.value,
    contentType: editorContentType.value,
    autofocus: payload.autofocus,
    editable: !payload?.readonly,

    onCreate: ({ editor }) => {
      // Apply model changes that arrived before the editor was ready.
      if (payload?.model.value !== initialValue) {
        editor.commands.setContent(toEditorContent(payload.model.value), { contentType: editorContentType.value })
      }

      // Force placeholder decorations to render immediately without needing focus
      if (payload?.placeholder) {
        editor.view.dispatch(editor.state.tr)
      }
    },

    onUpdate: ({ editor }) => {
      if (payload.emitOnBlur) {
        return
      }

      updateModel(editor as any)
    },

    onFocus: () => {
      const { isFocused } = payload.getWysiwygStore()

      isFocused.value = true
    },

    onBlur: ({ editor }) => {
      const { isFocused, mentionActive } = payload.getWysiwygStore()

      isFocused.value = false

      // Leaving with the picker open (picking itself keeps the focus): keep what was typed as text
      if (mentionActive.value) {
        editor.commands.dismissPreMention()
      }

      if (payload.emitOnBlur) {
        updateModel(editor as any)
      }

      payload.onBlur?.()
    },
  })

  function updateModel(_editor: NonUndefined<typeof editor.value>) {
    const value = getCurrentContent(_editor)
    const isEmpty = !value
    const emptyValue = payload?.emptyValue
    const nextValue = isEmpty ? emptyValue : value

    // An unchanged text is not an edit
    if (typeof nextValue === 'string' && (nextValue === (payload.model.value ?? emptyValue) || nextValue === lastEmitted)) {
      return
    }

    lastEmitted = nextValue
    payload.model.value = nextValue
  }

  // Sync value from parent
  function getCurrentContent(_editor: NonUndefined<typeof editor.value>) {
    let value

    try {
      if (contentType.value === 'text') {
        value = wysiwygContentToMentionText(_editor.getJSON(), getMentions())
      } else if (contentType.value === 'html') {
        value = getWysiwygHtmlWithMentionText(_editor, getMentions())
      } else if (contentType.value === 'json') {
        value = _editor.getJSON()
      } else if (contentType.value === 'markdown') {
        value = _editor.getMarkdown()
      }
    } catch {
      value = _editor.getText()
    }

    return value
  }

  watch(payload?.model, newVal => {
    if (!editor.value) {
      return
    }

    const currentContent = getCurrentContent(editor.value)
    const newContent = typeof newVal === 'object'
      ? JSON.stringify(newVal)
      : String(newVal ?? '')

    if (currentContent !== newContent) {
      // Changed from outside: a later edit back to the last emitted value is an edit again
      lastEmitted = undefined

      // Store current cursor position
      const currentSelection = editor.value.state.selection
      const currentPos = currentSelection.from

      // Set the new content
      editor.value.commands.setContent(toEditorContent(newVal), { contentType: editorContentType.value })

      // Restore cursor position if the position is still valid in the new content
      const newDoc = editor.value.state.doc
      if (currentPos <= newDoc.content.size) {
        editor.value.commands.setTextSelection(currentPos)
      }
    }
  })

  return {
    editor,
    commit: () => editor.value && updateModel(editor.value),
  }
}
