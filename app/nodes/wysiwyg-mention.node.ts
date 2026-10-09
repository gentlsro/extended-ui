import type { ChainedCommands, Range } from '@tiptap/core'
import {
  combineTransactionSteps,
  findChildrenInRange,
  getChangedRanges,
  mergeAttributes,
  Node,
} from '@tiptap/core'
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import type { EditorState, Transaction } from '@tiptap/pm/state'

// Types
import type { IWysiwygMention } from '../types/wysiwyg-mention.type'

// Functions
import { createVueNodeViewRenderer } from '../functions/create-vue-node-view-renderer'
import { replaceElement } from '../functions/replace-node-element'
import {
  createWysiwygMentionNode,
  findWysiwygMentionTextMatches,
  getWysiwygMentionStoredText,
} from '../functions/wysiwyg-mention-text'
import type { IWysiwygMentionNodeAttrs } from '../functions/wysiwyg-mention-text'

// Stores
import type { useWysiwygStore } from '../stores/wysiwyg.store'

// Components
import WysiwygMentionComponent from '../components/WysiwygMention.vue'

export type MentionAttrs = {
  id: string
  label: string
  mentionType: string
  displayText: string

  /**
   * Stored text of the mention, for mention types with a `text` config
   */
  source?: string
}

const MENTION_TEXT_META = 'wysiwygMentionText'

/**
 * Replaces text matching a mention type's `text.pattern` with mention nodes
 * inside the given ranges (the whole document when omitted)
 */
function convertMentionText(payload: {
  state: EditorState
  mentions: IWysiwygMention[]
  ranges?: Range[]
}): Transaction | undefined {
  const { state, mentions, ranges = [{ from: 0, to: state.doc.content.size }] } = payload
  const mentionType = state.schema.nodes.mention

  if (!mentionType || !mentions.some(mention => mention.text)) {
    return
  }

  const replacements: Array<{ from: number, to: number, node: ProseMirrorNode }> = []
  const visitedTextblocks = new Set<number>()

  ranges.forEach(range => {
    const textblocks = findChildrenInRange(state.doc, range, node => node.isTextblock)

    textblocks.forEach(({ node: textblock, pos }) => {
      if (visitedTextblocks.has(pos) || textblock.type.spec.code) {
        return
      }

      visitedTextblocks.add(pos)

      textblock.forEach((child, offset) => {
        const isCode = child.marks.some(mark => mark.type.spec.code)

        if (!child.isText || !child.text || isCode) {
          return
        }

        const childPos = pos + 1 + offset

        findWysiwygMentionTextMatches(child.text, mentions).forEach(match => {
          replacements.push({
            from: childPos + match.from,
            to: childPos + match.to,
            node: mentionType.create(createWysiwygMentionNode(match).attrs),
          })
        })
      })
    })
  })

  if (!replacements.length) {
    return
  }

  const tr = state.tr

  // From the end, so earlier positions stay valid
  replacements
    .sort((a, b) => b.from - a.from)
    .forEach(({ from, to, node }) => tr.replaceWith(from, to, node))

  return tr.setMeta(MENTION_TEXT_META, true)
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
      /**
       * Close the mention picker, keeping what was typed (trigger and search) as plain text
       */
      dismissPreMention: () => ReturnType
    }
  }
}

export function wysiwygMentionNode(payload: {
  getWysiwygStore: () => ReturnType<typeof useWysiwygStore>
}) {
  const { getWysiwygStore } = payload

  function getMentionText(node: { attrs?: IWysiwygMentionNodeAttrs }) {
    return getWysiwygMentionStoredText(node.attrs ?? {}, getWysiwygStore().mentions.value ?? [])
  }

  return Node.create({
    name: 'mention',
    inline: true,
    group: 'inline',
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

        // Stored text (for mention types with a `text` config)
        source: {
          default: null,
          parseHTML: element => {
            return element.getAttribute('data-source')
          },
          renderHTML: attributes => {
            return {
              ...(attributes.source && { 'data-source': attributes.source }),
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

    renderHTML({ HTMLAttributes, node }) {
      return [
        'span',
        mergeAttributes(
          this.options.HTMLAttributes,
          HTMLAttributes,
          { 'data-type': 'mention' },
        ),
        node.attrs.label ?? node.attrs.id ?? '',
      ]
    },

    renderText({ node }) {
      return getMentionText(node) ?? ''
    },

    // Markdown serialization - renders mention as HTML span that can be parsed back
    renderMarkdown(node, helpers) {
      const text = getMentionText(node)

      if (text !== undefined) {
        return text
      }

      const id = node.attrs?.id ?? ''
      const label = node.attrs?.label ?? id
      const mentionType = node.attrs?.mentionType ?? ''
      const content = node.content ? helpers.renderChildren(node.content) : label

      // Render as inline HTML that parseHTML can recognize
      return `<span data-type="mention" data-id="${id}" data-label="${label}" data-mention-type="${mentionType}">${content}</span>`
    },

    addNodeView() {
      return createVueNodeViewRenderer(WysiwygMentionComponent)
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
                  source: attrs.source,
                },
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
                  source: attrs.source,
                },
              },
            )
            .run()
        },

        dismissPreMention: () => ({ tr, dispatch }: { tr: Transaction, dispatch?: (tr: Transaction) => void }) => {
          const { preMentionId, mentionActive } = getWysiwygStore()
          const mentionId = preMentionId.value

          mentionActive.value = undefined
          preMentionId.value = undefined

          if (!mentionId) {
            return false
          }

          let target: { pos: number, node: ProseMirrorNode } | undefined

          tr.doc.descendants((node, pos) => {
            if (node.type.name === 'pre-mention-span' && node.attrs.id === mentionId) {
              target = { pos, node }

              return false
            }
          })

          if (!target) {
            return false
          }

          if (dispatch) {
            const { pos, node } = target
            const text = node.textContent

            text
              ? tr.replaceWith(pos, pos + node.nodeSize, tr.doc.type.schema.text(text))
              : tr.delete(pos, pos + node.nodeSize)
          }

          return true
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

    // Turn stored mention text of the initial content into mentions
    onCreate() {
      const tr = convertMentionText({
        state: this.editor.state,
        mentions: getWysiwygStore().mentions.value ?? [],
      })

      // Loading is not an edit: no history entry, no update event
      if (tr) {
        this.editor.view.dispatch(tr.setMeta('addToHistory', false).setMeta('preventUpdate', true))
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
        // Turn typed, pasted or set mention text into mentions
        new Plugin({
          key: new PluginKey('mentionText'),
          appendTransaction: (transactions, oldState, newState) => {
            const isRelevant = transactions.some(tr => tr.docChanged && !tr.getMeta(MENTION_TEXT_META))

            if (!isRelevant) {
              return
            }

            const ranges = getChangedRanges(combineTransactionSteps(oldState.doc, [...transactions]))
              .map(({ newRange }) => newRange)

            return convertMentionText({
              state: newState,
              mentions: getWysiwygStore().mentions.value ?? [],
              ranges,
            })
          },
        }),

        new Plugin({
          key: new PluginKey('mention'),
          props: {
            // A click on a mention puts the caret beside it (the nearer side), like a click on a word; selecting it
            // would make the next key replace it. Shift+Arrow, a drag or a double click still select it
            handleClickOn: (view, _pos, node, nodePos, event, direct) => {
              if (!direct || node.type.name !== this.name || event.shiftKey || event.detail > 1) {
                return false
              }

              const rect = (view.nodeDOM(nodePos) as HTMLElement | null)?.getBoundingClientRect()
              const isAfter = !rect || event.clientX > rect.left + rect.width / 2
              const pos = isAfter ? nodePos + node.nodeSize : nodePos

              view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, pos)))

              return true
            },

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
                // Set virtual element: the caret's line, so a picker above it does not cover the text being typed
                const rect = view.coordsAtPos(view.state.selection.from)
                mentionRect.value = () => ({
                  height: rect.bottom - rect.top,
                  width: 0,
                  bottom: rect.bottom,
                  right: rect.right,
                  left: rect.left,
                  x: rect.left,
                  top: rect.top,
                  y: rect.top,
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
                    // Caret after the trigger, inside the pre-mention, so typing searches; found in the new document
                    // because a trigger typed over a selection moves positions. Same transaction, or the
                    // selection update would close the picker.
                    .command(({ tr }) => {
                      let preMentionEnd: number | undefined

                      tr.doc.descendants((node, pos) => {
                        if (node.type.name === 'pre-mention-span' && node.attrs.id === uuid) {
                          preMentionEnd = pos + node.nodeSize - 1

                          return false
                        }
                      })

                      if (preMentionEnd !== undefined) {
                        tr.setSelection(TextSelection.create(tr.doc, preMentionEnd))
                      }

                      return true
                    })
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

              // Enter and Tab pick the highlighted row; with none highlighted (the rows were just rebuilt), the first
              if (event.key === 'Enter' || event.key === 'Tab') {
                const listStore = mentionListEl.value?.store()

                if (listStore && !listStore.itemFocused.value) {
                  listStore.itemFocusedIdx.value = listStore.listItems.value.findIndex(item => !('isGroup' in item))
                }

                // Tab with nothing to pick, or with a modifier (Shift+Tab goes back), does what it does without the
                // picker (moves the focus, or e.g. indents a list item); the picker closes first, keeping what was typed
                if (event.key === 'Tab') {
                  const isPicking = !!listStore?.itemFocused.value
                    && !event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey

                  if (!isPicking) {
                    this.editor.commands.dismissPreMention()

                    return false
                  }

                  event.preventDefault()
                  listStore.handleSelect(listStore.itemFocused.value)

                  return true
                }
              }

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
