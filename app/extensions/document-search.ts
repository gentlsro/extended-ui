import { Extension } from '@tiptap/core'
import type { Node as PMNode } from '@tiptap/pm/model'
import type { Transaction } from '@tiptap/pm/state'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

type Match = { from: number, to: number }
type Search = { query: string, matchCase: boolean }
type SearchState = Search & {
  matches: Match[]
  active: number
  decorations: DecorationSet
}

export const documentSearchKey = new PluginKey<SearchState>('wysiwygDocumentSearch')

// A change of marks can split a word. Join adjacent text, but never replace
// through an inline atom (a mention, image or file) or across blocks.
export function documentMatches(doc: PMNode, search: Search) {
  const matches: Match[] = []
  if (!search.query) {
    return matches
  }

  const literal = search.query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  // Look ahead so a match doesn't consume the start of the next one.
  const pattern = new RegExp(`(?=(${literal}))`, search.matchCase ? 'gu' : 'giu')
  let start = 0
  let text = ''

  function flush() {
    for (const match of text.matchAll(pattern)) {
      const from = start + match.index
      matches.push({ from, to: from + match[1]!.length })
    }
    text = ''
  }

  doc.descendants((node, pos) => {
    if (!node.isText) {
      return
    }

    if (pos !== start + text.length) {
      flush()
      start = pos
    }

    text += node.text
  })
  flush()

  return matches
}

// A whole link loses its non-inclusive mark with insertText. Take marks
// directly from the matched text, independently of the caret's stored marks.
export function replaceMatch(tr: Transaction, { from, to }: Match, text: string) {
  const original = tr.doc.textBetween(from, to)
  if (original === text) {
    return
  }
  if (!text) {
    tr.delete(from, to)

    return
  }

  const { schema } = tr.doc.type
  const runs = tr.doc.slice(from, to).content
  if (runs.childCount === 1) {
    tr.replaceWith(from, to, schema.text(text, runs.firstChild!.marks))

    return
  }

  // Keep unchanged ends in their existing styles. Distribute the changed
  // middle across the original runs without cutting an emoji in half.
  const segmenter = new Intl.Segmenter()
  const source = Array.from(segmenter.segment(original))
  const target = Array.from(segmenter.segment(text))
  let start = 0
  while (start < source.length && source[start]!.segment === target[start]?.segment) {
    start++
  }
  let end = source.length
  let limit = target.length
  while (end > start && limit > start && source[end - 1]!.segment === target[limit - 1]!.segment) {
    end--
    limit--
  }

  const nodes: PMNode[] = []
  let run = 0
  let runEnd = runs.child(0).nodeSize
  let runStart = 0
  target.forEach(({ index: textIndex }, index) => {
    let offset = index
    if (index >= limit) {
      offset = end + index - limit
    } else if (index >= start) {
      offset = start + Math.floor((index - start) * (end - start) / (limit - start))
    }
    const position = source[offset]?.index ?? original.length - 1
    while (position >= runEnd) {
      if (textIndex > runStart) {
        nodes.push(schema.text(text.slice(runStart, textIndex), runs.child(run).marks))
        runStart = textIndex
      }
      runEnd += runs.child(++run).nodeSize
    }
  })
  nodes.push(schema.text(text.slice(runStart), runs.child(run).marks))
  tr.replaceWith(from, to, nodes)
}

// Reconfiguring the plugin list destroys every plugin view, including the
// pointer listeners of a drag in progress. Keep search dormant between uses.
export const documentSearch = Extension.create({
  name: 'wysiwygDocumentSearch',
  addProseMirrorPlugins() {
    return [
      searchPlugin(),
    ]
  },
})

function searchPlugin() {
  return new Plugin<SearchState>({
    key: documentSearchKey,
    state: {
      init: () => ({
        query: '',
        matchCase: false,
        matches: [],
        active: 0,
        decorations: DecorationSet.empty,
      }),
      apply(tr, previous) {
        const action = tr.getMeta(documentSearchKey) as (Search | { active: number }) | undefined
        if (!action && (!tr.docChanged || !previous.query)) {
          return previous
        }

        const search = action && 'query' in action
          ? action
          : previous
        const matches = tr.docChanged || search !== previous
          ? documentMatches(tr.doc, search)
          : previous.matches
        let index = 0
        if (action && 'active' in action) {
          index = action.active
        } else if (action && !tr.selection.empty) {
          // Find can open from the selection toolbar. Keep that occurrence
          // active even when the same word appears earlier in the document.
          index = Math.max(0, matches.findIndex(match => match.from === tr.selection.from))
        }
        const active = matches.length
          ? (index + matches.length) % matches.length
          : 0
        // Keep overlapping hits navigable without asking ProseMirror to split
        // every intersecting pair of decorations. The active hit stays whole.
        const highlights: Decoration[] = []
        let end = 0
        matches.forEach((match, i) => {
          const from = Math.max(end, match.from)
          const to = i < active
            ? Math.min(match.to, matches[active]!.from)
            : match.to
          if (from < to) {
            highlights.push(Decoration.inline(from, to, {
              class: i === active
                ? 'wysiwyg-match is-current'
                : 'wysiwyg-match',
            }))
            end = to
          }
        })

        return {
          query: search.query,
          matchCase: search.matchCase,
          matches,
          active,
          decorations: DecorationSet.create(tr.doc, highlights),
        }
      },
    },
    props: {
      decorations: state => documentSearchKey.getState(state)?.decorations,
    },
  })
}
