import type { AnyExtension, JSONContent } from '@tiptap/core'
import { flattenExtensions, getSchema } from '@tiptap/core'
import { MarkdownManager } from '@tiptap/markdown'
import type { DOMOutputSpec, Mark, Node as ProseMirrorNode, Schema, TagParseRule } from '@tiptap/pm/model'
import type { ElementNode, Node as HtmlNode } from 'ultrahtml'
import { ELEMENT_NODE, parse, TEXT_NODE } from 'ultrahtml'
import { createEditorParser } from '../extensions/markdown'

/**
 * The editor's content as HTML without a DOM, for the server render and the moment before the editor mounts:
 * a refresh shows the content instead of an empty box. It renders the document through the schema's own
 * `renderHTML`, so it looks like the editor; node views (images, files, mentions) show their plain HTML
 */

const VOID_TAGS = new Set([
  'area',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'source',
  'wbr',
])

export function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function isAttrs(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value) && !('nodeType' in value)
}

function renderSpec(spec: DOMOutputSpec, content: string): string {
  if (typeof spec === 'string') {
    return escapeHtml(spec)
  }

  // A DOM node or `{ dom, contentDOM }` needs a document; only array specs render here
  if (!Array.isArray(spec)) {
    return content
  }

  const [tagSpec, ...rest] = spec as [string, ...unknown[]]
  const tag = tagSpec.split(' ').at(-1)!
  let attrs = ''
  let children = ''

  rest.forEach((child, idx) => {
    if (idx === 0 && isAttrs(child)) {
      attrs = Object.entries(child)
        .filter(([, value]) => value !== null && value !== undefined && value !== false)
        .map(([key, value]) => ` ${key}="${escapeHtml(String(value))}"`)
        .join('')

      return
    }

    children += child === 0
      ? content
      : renderSpec(child as DOMOutputSpec, content)
  })

  return VOID_TAGS.has(tag)
    ? `<${tag}${attrs}>`
    : `<${tag}${attrs}>${children}</${tag}>`
}

function renderMark(mark: Mark, inner: string) {
  const toDOM = mark.type.spec.toDOM

  try {
    return toDOM
      ? renderSpec(toDOM(mark, true), inner)
      : inner
  } catch {
    return inner
  }
}

/** Markup for node types whose node view draws more than their `renderHTML` (mentions, files, floated images) */
export type IWysiwygStaticRenderers = Record<
  string,
  (node: ProseMirrorNode, renderContent: (node: ProseMirrorNode) => string) => string | undefined
>

function renderNode(node: ProseMirrorNode, renderers: IWysiwygStaticRenderers = {}): string {
  const custom = renderers[node.type.name]?.(node, parent => {
    let html = ''

    parent.forEach(child => {
      html += renderNode(child, renderers)
    })

    return html
  })

  if (custom !== undefined || node.isText) {
    const html = custom ?? escapeHtml(node.text ?? '')

    return node.marks.toReversed().reduce((inner, mark) => renderMark(mark, inner), html)
  }

  let content = ''

  node.forEach(child => {
    content += renderNode(child, renderers)
  })

  const toDOM = node.type.spec.toDOM

  try {
    return toDOM
      ? renderSpec(toDOM(node), content)
      : content
  } catch {
    return content
  }
}

// HTML (the html content type, and HTML inside markdown) through the schema's parse rules ----------------------

type ISimpleSelector = { tag?: string, attrs: Array<{ name: string, value?: string }> }

const SELECTOR_RE = /^([a-z][\w-]*|\*)?((?:\[[\w-]+(?:="[^"]*")?\])*)$/i
const SELECTOR_ATTR_RE = /\[([\w-]+)(?:="([^"]*)")?\]/g

const parseRulesCache = new WeakMap<Schema, ReturnType<typeof collectParseRules>>()

// Highest priority first, as ProseMirror's own parser takes them (a task list's `ul[data-type="taskList"]` before
// a bullet list's `ul`); equal ones in schema order
function collectParseRules(schema: Schema) {
  const byPriority = <T>(types: T[], rulesOf: (type: T) => TagParseRule[]) => types
    .flatMap(type => rulesOf(type).map(rule => ({ type, rule })))
    .sort((a, b) => (b.rule.priority ?? 50) - (a.rule.priority ?? 50))

  return {
    nodes: byPriority(Object.values(schema.nodes), type => (type.spec.parseDOM ?? []) as TagParseRule[]),
    marks: byPriority(Object.values(schema.marks), type => (type.spec.parseDOM ?? []) as TagParseRule[]),
  }
}

function parseRulesOf(schema: Schema) {
  let rules = parseRulesCache.get(schema)

  if (!rules) {
    rules = collectParseRules(schema)
    parseRulesCache.set(schema, rules)
  }

  return rules
}

// `tag`, `tag[attr]` and `tag[attr="value"]`, the selectors parse rules use; anything else does not match
function parseSelector(selector: string): ISimpleSelector[] | undefined {
  const parts = selector.split(',').map(part => part.trim())
  const parsed: ISimpleSelector[] = []

  for (const part of parts) {
    const match = SELECTOR_RE.exec(part)

    if (!match) {
      return undefined
    }

    const attrs = [
      ...(match[2] ?? '').matchAll(SELECTOR_ATTR_RE),
    ].map(([, name, value]) => ({ name: name!, value }))

    parsed.push({
      tag: match[1] && match[1] !== '*'
        ? match[1].toLowerCase()
        : undefined,
      attrs,
    })
  }

  return parsed
}

function matchesSelector(element: ElementNode, selector: string) {
  return !!parseSelector(selector)?.some(({ tag, attrs }) => {
    return (!tag || element.name.toLowerCase() === tag)
      && attrs.every(({ name, value }) => {
        return name in element.attributes && (value === undefined || element.attributes[name] === value)
      })
  })
}

function textOf(node: HtmlNode): string {
  if (node.type === TEXT_NODE) {
    return node.value
  }

  return (node.children ?? []).map(textOf).join('')
}

// Enough of an element for the attribute parsers of Tiptap extensions
function toElementLike(element: ElementNode) {
  const attributes = element.attributes
  const styleText = attributes.style ?? ''
  const style = Object.fromEntries(styleText.split(';').map(rule => {
    const [key, ...value] = rule.split(':')

    return [
      key?.trim().replace(/-([a-z])/g, (_, char: string) => char.toUpperCase()) ?? '',
      value.join(':').trim(),
    ]
  }).filter(([key]) => key))

  return {
    tagName: element.name.toUpperCase(),
    nodeName: element.name.toUpperCase(),
    getAttribute: (name: string) => attributes[name] ?? null,
    hasAttribute: (name: string) => name in attributes,
    style: {
      ...style,
      getPropertyValue: (name: string) => style[name.replace(/-([a-z])/g, (_, char: string) => char.toUpperCase())] ?? '',
    },
    classList: {
      contains: (name: string) => (attributes.class ?? '').split(/\s+/).includes(name),
    },
    textContent: textOf(element),
    innerHTML: '',
    querySelector: () => null,
    querySelectorAll: () => [],
    // (a table cell looks for its column's width there)
    parentElement: null,
    closest: () => null,
    children: [],
    childNodes: [],
    firstChild: null,
  }
}

function decodeEntities(text: string) {
  return text
    .replace(/&nbsp;/g, '\u00A0')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&amp;/g, '&')
}

function withMark(nodes: JSONContent[], mark: { type: string, attrs?: Record<string, any> }): JSONContent[] {
  return nodes.map(node => {
    return node.type === 'text'
      ? {
          ...node,
          marks: [
            ...(node.marks ?? []),
            mark,
          ],
        }
      : { ...node, content: node.content && withMark(node.content, mark) }
  })
}

function htmlNodesToJson(nodes: HtmlNode[], schema: Schema): JSONContent[] {
  return nodes.flatMap((node): JSONContent[] => {
    if (node.type === TEXT_NODE) {
      return node.value
        ? [
            {
              type: 'text',
              text: decodeEntities(node.value),
            },
          ]
        : []
    }

    if (node.type !== ELEMENT_NODE) {
      return []
    }

    // What can run never gets here: only what the schema knows renders, through its own `renderHTML`
    if ([
      'script',
      'style',
      'template',
      'iframe',
      'object',
    ].includes(node.name.toLowerCase())) {
      return []
    }

    for (const { type: nodeType, rule } of parseRulesOf(schema).nodes) {
      if (!rule.tag || !matchesSelector(node, rule.tag)) {
        continue
      }

      const attrs = rule.getAttrs
        ? rule.getAttrs(toElementLike(node) as any)
        : rule.attrs

      if (attrs === false) {
        continue
      }

      const content = nodeType.isLeaf
        ? undefined
        : htmlNodesToJson(node.children, schema)

      return [
        {
          type: nodeType.name,
          attrs: attrs ?? undefined,
          ...(content?.length
            ? { content }
            : {}),
        },
      ]
    }

    for (const { type: markType, rule } of parseRulesOf(schema).marks) {
      if (!rule.tag || !matchesSelector(node, rule.tag)) {
        continue
      }

      const attrs = rule.getAttrs
        ? rule.getAttrs(toElementLike(node) as any)
        : rule.attrs

      if (attrs === false) {
        continue
      }

      return withMark(htmlNodesToJson(node.children, schema), { type: markType.name, attrs: attrs ?? undefined })
    }

    return htmlNodesToJson(node.children, schema)
  })
}

function createMarkdownManager(extensions: AnyExtension[], schema: Schema) {
  const manager = new MarkdownManager({
    extensions,
    marked: createEditorParser(),
    markedOptions: { gfm: true },
  })
  const inlineTypes = new Set(Object.values(schema.nodes).filter(type => type.isInline).map(type => type.name))

  // Without a DOM the manager keeps HTML as literal text; the nodes the editor writes as HTML read back here
  // `parseHTMLToken` is private in its types; this replaces it on this one instance
  const overridable = manager as unknown as { parseHTMLToken: (token: { text?: string, raw?: string, block?: boolean }) => unknown }

  overridable.parseHTMLToken = token => {
    const html = token.text || token.raw || ''

    if (!html.trim()) {
      return null
    }

    const content = htmlNodesToJson(parse(html).children, schema)

    if (!token.block) {
      return content.filter(node => inlineTypes.has(node.type!))
    }

    // Inline nodes on a line of their own go in a paragraph, as the editor would put them
    return content.reduce<JSONContent[]>((blocks, node) => {
      if (!inlineTypes.has(node.type!)) {
        return [...blocks, node]
      }

      const last = blocks.at(-1)

      if (last?.type === 'paragraph') {
        last.content = [
          ...(last.content ?? []),
          node,
        ]

        return blocks
      }

      return [
        ...blocks,
        {
          type: 'paragraph',
          content: [node],
        },
      ]
    }, [])
  }

  return manager
}

/**
 * Renders editor content (`json`, or what `contentType` says) to HTML without a DOM
 */
export function wysiwygContentToStaticHtml(payload: {
  content: unknown
  contentType: 'html' | 'json' | 'markdown'
  extensions: AnyExtension[]
  renderers?: IWysiwygStaticRenderers
}): string {
  const { content, contentType, extensions, renderers } = payload

  if (content === null || content === undefined || content === '') {
    return ''
  }

  try {
    const schema = getSchema(extensions)
    let json = content as JSONContent

    if (contentType === 'markdown') {
      json = createMarkdownManager(extensions, schema).parse(String(content)) as JSONContent
    } else if (contentType === 'html') {
      json = {
        type: 'doc',
        content: htmlNodesToJson(parse(String(content)).children, schema),
      }
    }

    const doc = schema.nodeFromJSON(json)
    let html = renderNode(doc, renderers)

    // The editor keeps an empty paragraph to type into after a last list, heading or quote: same height before it mounts
    const hasTrailingNode = flattenExtensions(extensions).some(extension => extension.name === 'trailingNode')

    if (hasTrailingNode && doc.lastChild && doc.lastChild.type.name !== 'paragraph') {
      html += '<p><br class="ProseMirror-trailingBreak"></p>'
    }

    return html
  } catch (error) {
    console.warn('[Wysiwyg] Could not render the content without the editor', error)

    return ''
  }
}
