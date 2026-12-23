import type { Parser } from 'prosemirror-highlight'
import type { HighlighterCore, LanguageInput } from '@shikijs/core'

let highlighter: HighlighterCore | undefined
let highlighterPromise: Promise<void> | undefined
let parser: Parser | undefined
let bundledLanguages: Record<string, LanguageInput> | undefined
let isHighlighterFailed = false

const languagePromises = new Map<string, Promise<void>>()
const failedLanguages = new Set<string>()

function loadHighlighter() {
  highlighterPromise ??= Promise.all([
    // Not `shiki/core`: in Nitro's build it also loads the WebAssembly engine, which this highlighter never uses
    import('@shikijs/core'),
    import('@shikijs/engine-javascript'),
    import('shiki/langs'),
    import('@shikijs/themes/one-light'),
    import('@shikijs/themes/one-dark-pro'),
    import('prosemirror-highlight/shiki'),
  ]).then(async ([core, engine, langs, oneLight, oneDarkPro, { createParser }]) => {
    highlighter = await core.createHighlighterCore({
      themes: [oneLight.default, oneDarkPro.default],
      langs: [],
      engine: engine.createJavaScriptRegexEngine({ forgiving: true }),
    })

    bundledLanguages = langs.bundledLanguages
    // Tokens get the light color and `--shiki-dark` (switched in `wysiwyg.style.scss`)
    parser = createParser(highlighter, { themes: { light: 'one-light', dark: 'one-dark-pro' } })
  }).catch(() => {
    isHighlighterFailed = true
  })

  return highlighterPromise
}

function loadLanguage(language: string) {
  if (!languagePromises.has(language)) {
    const promise = highlighter!.loadLanguage(bundledLanguages![language]!)
      // Stays unhighlighted instead of retrying on every change
      .catch(() => void failedLanguages.add(language))

    languagePromises.set(language, promise)
  }

  return languagePromises.get(language)!
}

/**
 * `prosemirror-highlight` parser that loads Shiki (with the Monaco themes) and each language on first use;
 * while loading it returns a promise, then the plugin highlights again. Code blocks without a known
 * language stay plain
 */
export const shikiHighlightParser: Parser = options => {
  const { language } = options

  if (!language || isHighlighterFailed) {
    return []
  }

  if (!parser) {
    return loadHighlighter()
  }

  if (!bundledLanguages?.[language] || failedLanguages.has(language)) {
    return []
  }

  if (!highlighter!.getLoadedLanguages().includes(language)) {
    return loadLanguage(language)
  }

  return parser(options)
}
