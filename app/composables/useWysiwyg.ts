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
}

export function useWysiwyg(payload: IUseWysiwygPayload) {
  const contentType = computed(() => {
    if (payload?.contentType) {
      return payload.contentType as 'markdown' | 'json' | 'html'
    }

    return typeof payload?.model.value === 'string' ? 'html' : 'json'
  })

  // Extensions
  const extensions = computed(() => {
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
      ...(payload.mentions?.length
        ? [
            wysiwygMentionNode({ getWysiwygStore: () => payload.getWysiwygStore() }),
            wysiwygPreMentionNode(),
          ]
        : []),

      // Files
      ...(payload.allowFiles
        ? [fileHandler({ getStore: () => payload.getWysiwygStore() })]
        : []),
      fileNode(),

      // Submit
      ...(payload.onSubmit ? [submit(payload.onSubmit)] : []),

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
    } as EditorOptions['editorProps']
  })

  const editor = useTiptapEditor({
    content: payload?.model.value,
    extensions: extensions.value,
    editorProps: editorProps.value,
    contentType: contentType.value,
    editable: !payload?.readonly,

    onCreate: ({ editor }) => {
      // Force placeholder decorations to render immediately without needing focus
      if (payload?.placeholder) {
        editor.view.dispatch(editor.state.tr)
      }
    },

    onUpdate: ({ editor }) => {
      const value = getCurrentContent(editor as any)
      const isEmpty = !value
      const emptyValue = payload?.emptyValue

      payload.model.value = isEmpty ? emptyValue : value
    },

    onFocus: () => {
      const { isFocused } = payload.getWysiwygStore()

      isFocused.value = true
    },

    onBlur: () => {
      const { isFocused } = payload.getWysiwygStore()

      isFocused.value = false
    },
  })

  // Sync value from parent
  function getCurrentContent(_editor: NonUndefined<typeof editor.value>) {
    let value

    try {
      if (contentType.value === 'html') {
        value = _editor.getHTML()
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
      // Store current cursor position
      const currentSelection = editor.value.state.selection
      const currentPos = currentSelection.from

      // Set the new content
      editor.value.commands.setContent(newVal, { contentType: contentType.value })

      // Restore cursor position if the position is still valid in the new content
      const newDoc = editor.value.state.doc
      if (currentPos <= newDoc.content.size) {
        editor.value.commands.setTextSelection(currentPos)
      }
    }
  })

  return { editor }
}
