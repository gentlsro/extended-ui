import { decodeHtmlEntities, Extension } from '@tiptap/core'
import type { JSONContent } from '@tiptap/core'
import { MarkdownManager } from '@tiptap/markdown'
import { DOMSerializer } from '@tiptap/pm/model'
import type { Fragment } from '@tiptap/pm/model'
import { Plugin } from '@tiptap/pm/state'

// Copy from an HTML or JSON editor only needs renderers. Registering its tokenizers
// with the shared marked parser would also change how other editors read documents.
class ClipboardMarkdown extends MarkdownManager {
  override hasMarked() {
    return false
  }

  override renderNodeToMarkdown(...args: Parameters<MarkdownManager['renderNodeToMarkdown']>) {
    const { type, attrs } = args[0]
    switch (type) {
      case 'mention':
        return String(attrs?.source || attrs?.label || attrs?.id || '')
      case 'wysiwygFile':
        return String(attrs?.filepath?.split('/').at(-1) || attrs?.uuid || '')
      case 'wysiwygImage':
        return String(attrs?.alt || (attrs?.src ? `![](${attrs.src})` : ''))
      default:
        return super.renderNodeToMarkdown(...args)
    }
  }

  override serialize(doc: JSONContent) {
    // Tiptap HTML-encodes prose when writing Markdown. Carry the three literal
    // characters through rendering without decoding user-written entities in code or URLs.
    const marker = generateUUID()

    function prepare(node: JSONContent): JSONContent {
      if (node.text !== undefined) {
        return {
          type: 'text',
          text: node.text.replace(/[&<>]/g, char => char + marker),
          marks: node.marks?.filter(mark => mark.type !== 'textStyle'),
        }
      }

      return { ...node, content: node.content?.map(prepare) }
    }

    const taggedCharacter = new RegExp(`(&amp;|&lt;|&gt;|[&<>])${marker}`, 'g')

    return super.serialize(prepare(doc)).replace(taggedCharacter, (_, value: string) => decodeHtmlEntities(value))
  }
}

class ClipboardSerializer extends DOMSerializer {
  override serializeFragment(fragment: Fragment, options = {}, target?: HTMLElement | DocumentFragment) {
    const dom = super.serializeFragment(fragment, options, target)

    // The serializer also calls itself for each node's content.
    if (target) {
      return dom
    }

    const firstParagraphs = 'li > p:first-child, li[data-type="taskItem"] > div > p:first-child'
    for (const paragraph of dom.querySelectorAll(firstParagraphs)) {
      const siblings = Array.from(paragraph.parentElement!.children).slice(1)
      if (!paragraph.hasAttributes() && paragraph.hasChildNodes() && siblings.every(node => node.matches('ol, ul'))) {
        paragraph.replaceWith(...paragraph.childNodes)
      }
    }

    return dom
  }
}

function transformPastedHTML(html: string) {
  const template = document.createElement('template')
  template.innerHTML = html
  if (template.content.querySelector('[data-pm-slice]')) {
    return html
  }

  // Chromium copies computed styles, including the UI's default weight of 500.
  for (const element of template.content.querySelectorAll<HTMLElement>('[style]')) {
    const { style } = element
    const weight = Number(style.fontWeight)
    style.removeProperty('color')
    style.removeProperty('font-size')
    style.removeProperty('line-height')
    if (weight >= 600) {
      style.fontWeight = 'bold'
    } else if (weight > 0) {
      style.removeProperty('font-weight')
    }

    if (element.tagName === 'SPAN' && !['bold', 'bolder'].includes(style.fontWeight) && style.fontStyle !== 'italic'
      && !/underline|line-through/.test(style.textDecoration)) {
      element.removeAttribute('style')
    }
  }

  return template.innerHTML
}

export function clipboard() {
  return Extension.create({
    name: 'wysiwygClipboard',

    addProseMirrorPlugins() {
      const { editor } = this
      const serializer = DOMSerializer.fromSchema(editor.schema)
      let markdown: ClipboardMarkdown | undefined

      return [new Plugin({
        props: {
          transformPastedHTML,
          clipboardSerializer: new ClipboardSerializer(serializer.nodes, serializer.marks),
          clipboardTextSerializer: (slice, view) => {
            const { $from, $to } = view.state.selection
            if ($from.sameParent($to) && $from.parent.type.spec.code) {
              return $from.parent.textBetween($from.parentOffset, $to.parentOffset)
            }

            markdown ??= new ClipboardMarkdown({ extensions: editor.extensionManager.baseExtensions })

            // Part of a sentence copies as inline content, even inside a heading or nested list.
            if (slice.openStart && $from.sameParent($to) && $from.parent.isTextblock
              && ($from.parentOffset > 0 || $to.parentOffset < $to.parent.content.size)) {
              const content = $from.parent.content.cut($from.parentOffset, $to.parentOffset)

              return markdown.serialize({ type: 'paragraph', content: content.toJSON() })
            }

            let { content } = slice
            let ancestor = content
            // Only the deepest open list enclosing the entire selection contributes markers.
            for (let depth = Math.min(slice.openStart, slice.openEnd); depth > 0 && ancestor.childCount === 1; depth--) {
              const node = ancestor.firstChild!
              if (node.type.isInGroup('list')) {
                content = ancestor
              }
              ancestor = node.content
            }

            return markdown.serialize({ type: 'doc', content: content.toJSON() })
          },
        },
      })]
    },
  })
}
