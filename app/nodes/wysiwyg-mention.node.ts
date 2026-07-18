import type { ChainedCommands, Editor } from '@tiptap/core'
import { mergeAttributes, Node } from '@tiptap/core'
import { VueNodeViewRenderer } from '@tiptap/vue-3'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import type { EditorState } from '@tiptap/pm/state'

// Types
import type { IWysiwygMention } from '../types/wysiwyg-mention.type'

// Functions
import { replaceElement } from '../functions/replace-node-element'

// Stores
import type { useWysiwygStore } from '../stores/wysiwyg.store'

// Components
import WysiwygMentionComponent from '../components/WysiwygMention.vue'

export type MentionAttrs = {
  id: string
  label: string
  mentionType: string
  displayText: string
}

declare module '@tiptap/core' {
  // eslint-disable-next-line ts/consistent-type-definitions -- Tiptap requires interface for module augmentation
  interface Commands<ReturnType> {
    mention: {
      /**
       * Insert a mention node, replacing the pre-mention node if it exists
       */
      insertMention: (attrs: MentionAttrs) => ReturnType
      /**
       * Replace the pre-mention node with plain text (used for `replace` mode)
       */
      replacePreMentionWithText: (text: string) => ReturnType
    }
  }
}

export function wysiwygMentionNode(payload: {
  getWysiwygStore: () => ReturnType<typeof useWysiwygStore>
}) {
  const { getWysiwygStore } = payload

  return Node.create({
    name: 'mention',
    inline: true, // Ensures the node is inline
    group: 'inline',
    content: 'inline*', // Allows the node to contain inline content
    selectable: true,
    atom: true,
    draggable: true,

    addAttributes() {
      return {
        // ID
        id: {
          default: null,
          parseHTML: element => {
            return element.getAttribute('data-id')
          },
          renderHTML: attributes => {
            return {
              ...(attributes.id && { 'data-id': attributes.id }),
            }
          },
        },

        // Label
        label: {
          default: null,
          parseHTML: element => {
            return element.getAttribute('data-label')
          },
          renderHTML: attributes => {
            return {
              ...(attributes.label && { 'data-label': attributes.label }),
            }
          },
        },

        // Mention type
        mentionType: {
          default: null,
          parseHTML: element => {
            return element.getAttribute('data-mention-type')
          },
          renderHTML: attributes => {
            return {
              ...(attributes.mentionType && { 'data-mention-type': attributes.mentionType }),
            }
          },
        },
      }
    },

    parseHTML() {
      return [
        { tag: 'span[data-type="mention"]' },
      ]
    },

    renderHTML({ HTMLAttributes }) {
      return [
        'span',
        mergeAttributes(
          this.options.HTMLAttributes,
          HTMLAttributes,
          { 'data-type': 'mention' },
        ),
        0, // Content placeholder
      ]
    },

    // Markdown serialization - renders mention as HTML span that can be parsed back
    renderMarkdown(node, helpers) {
      const id = node.attrs?.id ?? ''
      const label = node.attrs?.label ?? id
      const mentionType = node.attrs?.mentionType ?? ''
      const content = node.content ? helpers.renderChildren(node.content) : label

      // Render as inline HTML that parseHTML can recognize
      return `<span data-type="mention" data-id="${id}" data-label="${label}" data-mention-type="${mentionType}">${content}</span>`
    },

    addNodeView() {
      return VueNodeViewRenderer(WysiwygMentionComponent)
    },

    addCommands() {
      return {
        insertMention: (attrs: MentionAttrs) => ({ chain, state }: { chain: () => ChainedCommands, state: EditorState }) => {
          const { preMentionId } = getWysiwygStore()
          const mentionId = preMentionId.value

          if (!mentionId) {
            // No pre-mention to replace, just insert at current position
            return chain()
              .insertContent({
                type: 'mention',
                attrs: {
                  id: attrs.id,
                  label: attrs.label,
                  mentionType: attrs.mentionType,
                },
                content: [{ type: 'text', text: attrs.displayText }],
              })
              .run()
          }

          // Find and replace the pre-mention node
          let targetPos: number | null = null
          let targetNodeSize: number | null = null

          state.doc.descendants((node: ProseMirrorNode, pos: number) => {
            if (node.attrs.id === mentionId) {
              targetPos = pos
              targetNodeSize = node.nodeSize

              return false // Stop traversing
            }
          })

          if (targetPos === null || targetNodeSize === null) {
            return false
          }

          return chain()
            .focus()
            .insertContentAt(
              { from: targetPos, to: targetPos + targetNodeSize },
              {
                type: 'mention',
                attrs: {
                  id: attrs.id,
                  label: attrs.label,
                  mentionType: attrs.mentionType,
                },
                content: [{ type: 'text', text: attrs.displayText }],
              },
            )
            .run()
        },

        replacePreMentionWithText: (text: string) => ({ chain, state }: { chain: () => ChainedCommands, state: EditorState }) => {
          const { preMentionId } = getWysiwygStore()
          const mentionId = preMentionId.value

          if (!mentionId) {
            return false
          }

          let targetPos: number | null = null
          let targetNodeSize: number | null = null

          state.doc.descendants((node: ProseMirrorNode, pos: number) => {
            if (node.attrs.id === mentionId) {
              targetPos = pos
              targetNodeSize = node.nodeSize

              return false
            }
          })

          if (targetPos === null || targetNodeSize === null) {
            return false
          }

          return chain()
            .focus()
            .insertContentAt(
              { from: targetPos, to: targetPos + targetNodeSize },
              text,
            )
            .run()
        },
      }
    },

    onSelectionUpdate() {
      const { mentionActive, preMentionId, mentionSearch } = getWysiwygStore()
      const mention = mentionActive.value

      if (!mention) {
        return
      }

      const { state, view } = this.editor
      const node = state.selection.$anchor.node()
      const nodeId = node?.attrs.id
      const storageId = preMentionId.value
      const nodeText = node?.textContent
      const charLength = mention.char.length

      if (nodeId !== storageId) {
        mentionActive.value = undefined
        preMentionId.value = undefined
        const content = view.dom.querySelector(`span[data-id="${storageId}"]`)?.textContent ?? ''

        // Replace the node with just text content of it
        replaceElement({
          editor: this.editor as any,
          selector: `span[data-id="${storageId}"]`,
          content,
        })

        return
      }

      mentionSearch.value = nodeText.slice(charLength)
    },

    // Handle key down
    addProseMirrorPlugins() {
      return [
        new Plugin({
          key: new PluginKey('mention'),
          props: {
            handleKeyDown: (view, event) => {
              const {
                editor,
                mentionByChar,
                mentionActive,
                mentionRect,
                preMentionId,
                mentionListEl,
              } = getWysiwygStore()

              if (!editor.value) {
                return false
              }

              // Open mention picker on relevant keys
              // Find matching mention trigger - supports both single char (e.g., '@') and multi-char (e.g., '{{')
              let matchedMention: typeof mentionActive.value
              let matchedTrigger = ''

              if (!mentionActive.value) {
                const allTriggers = Object.keys(mentionByChar.value ?? {})

                for (const trigger of allTriggers) {
                  if (trigger.length === 1) {
                    // Single character trigger - just check if event.key matches
                    if (event.key === trigger) {
                      matchedMention = mentionByChar.value?.[trigger]
                      matchedTrigger = trigger
                      break
                    }
                  } else {
                    // Multi-character trigger - check if preceding chars + event.key form the trigger
                    const precedingLength = trigger.length - 1
                    const from = Math.max(0, view.state.selection.from - precedingLength)
                    const precedingChars = view.state.doc.textBetween(from, view.state.selection.from)
                    const fullSequence = precedingChars + event.key

                    if (fullSequence === trigger) {
                      matchedMention = mentionByChar.value?.[trigger]
                      matchedTrigger = trigger
                      break
                    }
                  }
                }
              }

              let shouldOpenMentions = !!matchedMention

              if (shouldOpenMentions) {
                // For multi-char triggers, check the char before the trigger sequence
                const triggerStartPos = view.state.selection.from - (matchedTrigger.length - 1)
                const charBeforeTrigger = triggerStartPos > 0
                  ? view.state.doc.textBetween(triggerStartPos - 1, triggerStartPos)
                  : ''
                const isPreceedingCharAlphaNumeric = charBeforeTrigger.match(/^[a-z0-9]$/i)

                shouldOpenMentions = !isPreceedingCharAlphaNumeric
              }

              if (shouldOpenMentions && matchedMention) {
                // Set virtual element
                const rect = view.coordsAtPos(view.state.selection.from)
                mentionRect.value = () => ({
                  height: 0,
                  width: 0,
                  bottom: rect.bottom,
                  right: rect.right,
                  left: rect.left,
                  x: rect.left,
                  top: rect.bottom,
                  y: rect.bottom,
                })

                // Set active mention setup
                mentionActive.value = matchedMention

                // Save the `preMentionId` to be used later for handling state of picker and search
                const uuid = generateUUID()
                preMentionId.value = uuid

                // For multi-char triggers, we need to remove the preceding chars that are part of the trigger
                const precedingCharsToRemove = matchedTrigger.length - 1

                nextTick(() => {
                  const chain = this.editor.chain().focus()

                  // Delete the preceding characters that are part of the trigger (e.g., first '{' of '{{')
                  if (precedingCharsToRemove > 0) {
                    const from = this.editor.state.selection.from - precedingCharsToRemove
                    const to = this.editor.state.selection.from
                    chain.deleteRange({ from, to })
                  }

                  chain
                    .insertContent(`<span data-type="pre-mention" data-id="${uuid}">${matchedTrigger}</span>`)
                    .setTextSelection(this.editor.state.selection.to + 2) // Idk...
                    .run()
                })

                return true
              }

              if (!mentionActive.value) {
                return false
              }

              // Handle movement inside the mention picker
              const PICKER_KEYS = [
                'ArrowDown',
                'ArrowUp',
                'Enter',
              ]

              if (PICKER_KEYS.includes(event.key)) {
                mentionListEl.value?.handleKey(event, { force: true })

                return true
              }

              if (event.key === 'Escape') {
                mentionActive.value = undefined

                const storageId = preMentionId.value
                preMentionId.value = undefined
                const content = view.dom.querySelector(`span[data-id="${storageId}"]`)?.textContent ?? ''

                // Replace the node with just text content of it
                replaceElement({
                  editor: editor.value,
                  selector: `span[data-id="${storageId}"]`,
                  content: '',
                })

                nextTick(() => {
                  this.editor
                    .chain()
                    .focus()
                    .insertContent(content)
                    .run()
                })

                event.preventDefault()
                event.stopPropagation()

                return true
              }
            },
          },
        }),
      ]
    },
  })
}
