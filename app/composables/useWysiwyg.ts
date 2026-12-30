import type { NonUndefined } from 'utility-types'
import { useEditor as useTiptapEditor } from '@tiptap/vue-3'
import type { EditorOptions } from '@tiptap/vue-3'

import type { IWysiwygProps } from '../types/wysiwyg-props.type'

import type { useWysiwygStore } from '../stores/wysiwyg.store'

import { useWysiwygStaticWrap } from './useWysiwygStaticWrap'
import { starterKit } from '../extensions/starter-kit'
import { markdown } from '../extensions/markdown'
import { code } from '../extensions/code'
import { clipboard } from '../extensions/clipboard'
import { placeholder } from '../extensions/placeholder'
import { horizontalLine } from '../extensions/horizontal-line'
import { fontSize } from '../extensions/font-size'
import { textStyle } from '../extensions/text-style'
import { alignableBlocks, textAlignment } from '../extensions/text-alignment'
import type { IWysiwygStaticRenderers } from '../functions/wysiwyg-static-html'
import { escapeHtml, wysiwygContentToStaticHtml } from '../functions/wysiwyg-static-html'
import { findWysiwygMention } from '../functions/find-wysiwyg-mention'
import { wysiwygImageFallbackFloat, wysiwygImageFloat, wysiwygImageFreeX } from '../functions/wysiwyg-image-layout'
import { list } from '../extensions/list'
import { wysiwygLinkNode } from '../extensions/link'
import { submit } from '../extensions/submit'
import { fileHandler } from '../extensions/file-handler'
import { liveDrag } from '../extensions/live-drag'
import { documentSearch } from '../extensions/document-search'
import { freeWrap } from '../extensions/free-wrap'
import { details } from '../extensions/details'
import { table } from '../extensions/table'
import { inlinePreset } from '../extensions/inline-preset'
import { inlineRichTextStyle } from '../extensions/inline-rich-text-style'
import { inlineRichSelection } from '../extensions/inline-rich-selection'

import {
  normalizeInlinePastedText,
  wysiwygContentToMentionText,
  wysiwygMentionTextToContent,
  wysiwygMentionTextToInlineContent,
} from '../functions/wysiwyg-mention-text'
import { getWysiwygHtmlWithMentionText } from '../functions/wysiwyg-mention-html'
import { getDocWithoutPendingImages, IMAGE_UPLOADED, releaseImageUploads } from '../functions/wysiwyg-image-uploads'
import {
  canonicalizeInlineRichText,
  inlineRichContentToText,
  inlineRichTextToContent,
} from '../functions/wysiwyg-inline-rich-text'

import { fileNode } from '../nodes/file.node'
import { wysiwygCodeBlockNode } from '../nodes/code-block.node'
import { wysiwygImageNode } from '../nodes/image.node'
import { wysiwygMentionNode } from '../nodes/wysiwyg-mention.node'
import { wysiwygPreMentionNode } from '../nodes/wysiwyg-pre-mention.node'

export type IUseWysiwygPayload = IWysiwygProps & {
  model: Ref<any>
  getWysiwygStore: () => ReturnType<typeof useWysiwygStore>
  onSubmit?: () => void
  onBlur?: (event: FocusEvent) => void
}

export function useWysiwyg(payload: IUseWysiwygPayload) {
  const contentType = computed(() => {
    if (payload?.contentType) {
      return payload.contentType as NonNullable<IWysiwygProps['contentType']>
    }

    return typeof payload?.model.value === 'string'
      ? 'html'
      : 'json'
  })

  // Mentions (the store is not available until the editor is created)
  function getMentions() {
    return payload.getWysiwygStore().mentions.value ?? []
  }

  // The `inlineRich` preset stores text with inline HTML formatting
  const isInlineRich = payload.preset === 'inlineRich'
  const isInline = payload.preset === 'inline' || isInlineRich

  function toEditorContent(value: any, mentions = getMentions()) {
    if (contentType.value !== 'text') {
      return value
    }

    return isInlineRich
      ? inlineRichTextToContent(String(value ?? ''), mentions)
      : wysiwygMentionTextToContent(String(value ?? ''), mentions)
  }

  const editorContentType = computed(() => {
    return contentType.value === 'text'
      ? 'json'
      : contentType.value
  })

  function getMentionExtensions() {
    return payload.mentions?.length
      ? [
          wysiwygMentionNode({
            getWysiwygStore: () => payload.getWysiwygStore(),
          }),
          wysiwygPreMentionNode(),
        ]
      : []
  }

  const extensions = computed(() => {
    if (isInline) {
      return [
        ...inlinePreset({
          singleLine: payload.singleLine,
          marks: isInlineRich,
          isMentionActive: () => !!payload.getWysiwygStore().mentionActive.value,
        }),
        ...(isInlineRich
          ? [
              ...inlineRichTextStyle(),
              inlineRichSelection(),
            ]
          : []),
        ...(payload?.placeholder
          ? [
              placeholder(payload?.placeholder),
            ]
          : []),
        ...getMentionExtensions(),
        ...(payload.onSubmit
          ? [
              submit({
                onSubmit: payload.onSubmit,
                submitOnEnter: payload.submitOnEnter,
                isMentionActive: () => !!payload.getWysiwygStore().mentionActive.value,
              }),
            ]
          : []),
        ...(payload?.extensions || []),
      ]
    }

    return [
      ...(contentType.value === 'markdown'
        ? [
            markdown(),
          ]
        : []),

      starterKit(),
      ...alignableBlocks(),
      clipboard(),
      documentSearch,
      wysiwygLinkNode(),
      code(),
      wysiwygCodeBlockNode(),
      horizontalLine(),
      ...textStyle(),
      fontSize(),
      textAlignment(),
      ...list(),
      ...(payload?.placeholder
        ? [
            placeholder(payload?.placeholder),
          ]
        : []),

      ...(payload?.image
        ? [
            wysiwygImageNode(),
          ]
        : []),

      ...getMentionExtensions(),

      ...(payload.allowFiles
        ? [
            fileHandler({
              getStore: () => payload.getWysiwygStore(),
            }),
          ]
        : []),
      fileNode(),
      liveDrag({
        selector: '.wysiwyg-image-wrapper, .wysiwyg-file',
        types: ['wysiwygImage', 'wysiwygFile'],
      }),
      ...(payload?.image
        ? [
            freeWrap(),
          ]
        : []),

      ...(payload.onSubmit
        ? [
            submit({
              onSubmit: payload.onSubmit,
              submitOnEnter: payload.submitOnEnter,
              isMentionActive: () => !!payload.getWysiwygStore().mentionActive.value,
            }),
          ]
        : []),

      ...details(),

      // An app that brings its own table replaces this one
      ...(payload?.extensions?.some(({ name }) => name === 'table' || name === 'tableKit')
        ? []
        : table()),

      ...(payload?.extensions || []),
    ]
  })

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
          const linkEl = target.classList.contains('link')
            ? target
            : target.closest('.link') as HTMLElement
          const href = linkEl?.getAttribute('href')

          if (isCtrl && href) {
            window.open(href, '_blank')

            return true
          }
        }

        return false
      },

      // The inline presets take plain text only, with mentions parsed from it (pasted formatting would bring fonts and
      // colours from elsewhere)
      ...(isInline && {
        handlePaste: (_view, event, slice) => {
          const html = event.clipboardData?.getData('text/html') ?? ''
          const text = html.includes('data-pm-slice=')
            ? wysiwygContentToMentionText({
                type: 'doc',
                content: slice.content.toJSON(),
              }, getMentions())
            : event.clipboardData?.getData('text/plain')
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

  // After the editor is destroyed, so nothing redraws an image whose preview is gone
  onUnmounted(() => releaseImageUploads(payload.getWysiwygStore))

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

    onUpdate: ({ editor, transaction }) => {
      // An upload that ends after the blur has no other moment to be saved
      const isUploadedAfterBlur = transaction.getMeta(IMAGE_UPLOADED) && !editor.isFocused

      if (payload.emitOnBlur && !isUploadedAfterBlur) {
        return
      }

      updateModel(editor as any)
    },

    onFocus: () => {
      const { isFocused } = payload.getWysiwygStore()

      isFocused.value = true
    },

    onBlur: ({ editor, event }) => {
      const { isFocused, mentionActive } = payload.getWysiwygStore()

      isFocused.value = false

      // Leaving with the picker open (picking itself keeps the focus): keep what was typed as text
      if (mentionActive.value) {
        editor.commands.dismissPreMention()
      }

      if (payload.emitOnBlur) {
        updateModel(editor as any)
      }

      payload.onBlur?.(event)
    },
  })

  function updateModel(_editor: NonUndefined<typeof editor.value>) {
    const value = getCurrentContent(_editor)
    const isEmpty = !value
    const emptyValue = payload?.emptyValue
    const nextValue = isEmpty ? emptyValue : value

    // An unchanged text is not an edit, also when it was written differently (`&amp;` for `&`, `<b>` for `<strong>`)
    const currentValue = isInlineRich && typeof payload.model.value === 'string'
      ? canonicalizeInlineRichText(payload.model.value, getMentions())
      : payload.model.value

    if (typeof nextValue === 'string' && (nextValue === (currentValue ?? emptyValue) || nextValue === lastEmitted)) {
      return
    }

    lastEmitted = nextValue
    payload.model.value = nextValue
  }

  // Sync value from parent
  function getCurrentContent(_editor: NonUndefined<typeof editor.value>) {
    const doc = getDocWithoutPendingImages(_editor)
    let value

    try {
      if (contentType.value === 'text') {
        value = isInlineRich
          ? inlineRichContentToText(doc.toJSON(), getMentions())
          : wysiwygContentToMentionText(doc.toJSON(), getMentions())
      } else if (contentType.value === 'html') {
        // The editor keeps an empty paragraph after a last list or heading to type into; it is not content
        value = getWysiwygHtmlWithMentionText(_editor, getMentions(), doc).replace(/(?:<p><\/p>)+$/, '')
      } else if (contentType.value === 'json') {
        value = doc.toJSON()
      } else if (contentType.value === 'markdown') {
        value = _editor.storage.markdown.manager.serialize(doc.toJSON()).replace(/(?:\s*\n&nbsp;)*\s*$/, '')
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

    // JSON content compares as text: `getJSON()` is a new object every time
    const currentValue = getCurrentContent(editor.value)
    const currentContent = typeof currentValue === 'object' && currentValue !== null
      ? JSON.stringify(currentValue)
      : currentValue
    const newContent = typeof newVal === 'object'
      ? JSON.stringify(newVal)
      : isInlineRich
        ? canonicalizeInlineRichText(String(newVal ?? ''), getMentions())
        : String(newVal ?? '')

    if (currentContent !== newContent) {
      // Changed from outside: a later edit back to the last emitted value is an edit again
      lastEmitted = undefined

      // Store current cursor position
      const currentSelection = editor.value.state.selection
      const currentPos = currentSelection.from

      editor.value.commands.setContent(toEditorContent(newVal), { contentType: editorContentType.value })

      // Restore cursor position if the position is still valid in the new content
      const newDoc = editor.value.state.doc
      if (currentPos <= newDoc.content.size) {
        editor.value.commands.setTextSelection(currentPos)
      }
    }
  })

  // What the node views draw, as plain HTML (styled by `.is-static` in `wysiwyg.style.scss`), so the content
  // does not shift when the editor takes over
  const staticRenderers: IWysiwygStaticRenderers = {
    mention: node => {
      const mention = findWysiwygMention(payload.mentions ?? [], node.attrs.mentionType)
      const label = (mention?.char ?? '') + (node.attrs.label ?? node.attrs.id ?? '') + (mention?.appendChar ?? '')

      return `<span class="wysiwyg-static-mention">${escapeHtml(label)}</span>`
    },
    wysiwygFile: node => {
      const name = String(node.attrs.filepath ?? '').split('/').at(-1) || '…'

      return `<span class="wysiwyg-static-file">${escapeHtml(name)}</span>`
    },
    // The node view's markup, with its toggle; a closed section hides its content
    details: (node, renderContent) => {
      const isOpen = !!node.attrs.open
      const summary = node.child(0)
      const content = node.childCount > 1
        ? node.child(1)
        : undefined
      const openClass = isOpen
        ? 'is-open'
        : ''
      const hidden = isOpen
        ? ''
        : ' hidden'
      const contentHtml = content
        ? `<div data-type="detailsContent"${hidden}>${renderContent(content)}</div>`
        : ''

      return `<div data-type="details" class="${openClass}"><button type="button" tabindex="-1"></button>`
        + `<div><summary>${renderContent(summary)}</summary>${contentHtml}</div></div>`
    },
    wysiwygImage: node => {
      const { src, alt, width, height, float, style, freeX } = node.attrs
      const attrs = Object.entries({
        src: src ?? '',
        alt: alt ?? '',
        width,
        height,
        style,
      })
        .filter(([name, value]) => name === 'src' || name === 'alt' || (value !== null && value !== undefined && value !== ''))
        .map(([name, value]) => `${name}="${escapeHtml(String(value))}"`)
        .join(' ')
      // A float with an inset reserves the correct side even without JavaScript.
      // Keep the saved position for two-sided wrapping before hydration.
      const pixels = Number(width)
      if (wysiwygImageFloat({ float, height }) === 'free' && Number.isFinite(pixels) && pixels > 0) {
        const x = wysiwygImageFreeX(freeX)
        const side = x < 0.5
          ? 'left'
          : 'right'
        const inset = Math.min(x, 1 - x)

        return `<span class="wysiwyg-static-image" data-layout="free" data-side="${side}" data-free-x="${x}"`
          + ` style="float:${side};--image-width:${pixels}px;--inset:${inset}"><img ${attrs}></span>`
      }

      const side = wysiwygImageFallbackFloat({ float, height, freeX })
      const floatStyle = side === 'none'
        ? ''
        : ` style="float: ${side}"`
      const layout = side === 'none'
        ? 'inline'
        : 'float'

      return `<span class="wysiwyg-static-image" data-layout="${layout}"${floatStyle}><img ${attrs}></span>`
    },
  }

  // Before the editor mounts (and on the server) the content shows as plain HTML, so a refresh is not empty
  // Typed so the store's type does not depend on the extensions it renders with
  const staticHtml: ComputedRef<string> = computed(() => {
    if (editor.value) {
      return ''
    }

    return wysiwygContentToStaticHtml({
      content: toEditorContent(payload.model.value, payload.mentions ?? []),
      contentType: editorContentType.value,
      extensions: extensions.value,
      renderers: staticRenderers,
    })
  })

  if (import.meta.server && staticHtml.value.includes('data-layout="free"')) {
    useWysiwygStaticWrap()
  }

  return {
    editor,
    staticHtml,
    commit: () => editor.value && updateModel(editor.value),
  }
}
