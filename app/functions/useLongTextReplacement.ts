const longDataMap = ref(new Map<string, string>())

export function useLongTextReplacement() {
  function clear() {
    longDataMap.value.clear()
  }

  function replaceLongData(input: string): string {
    // Keep existing map entries so `<long_data[uuid]>` placeholders in an open
    // JSON/YAML editor can still be restored after another stringify pass.

    // Data URL on one line only: [^"\r\n]+ stops before next YAML line. [^"]+ would
    // greedily match newlines and swallow rest of document when no " below.
    const dataUrlRegex = /\bdata:image[^\r\n"]+/g

    // Regex for raw base64 strings (at least 100 chars, not part of a data URL)
    const base64Regex = /\b([A-Z0-9+/=]{100,})\b/gi

    // Regex for SVG blocks (very basic, matches <svg ...>...</svg>)
    const svgRegex = /<svg[\s\S]{100,}?<\/svg>/gi

    // Replace long data URLs
    let result = input.replace(dataUrlRegex, match => {
      const uuid = generateUUID()
      longDataMap.value.set(uuid, match)

      return `<long_data[${uuid}]>`
    })

    // Replace long SVGs
    result = result.replace(svgRegex, match => {
      const uuid = generateUUID()
      longDataMap.value.set(uuid, match)

      return `<long_data[${uuid}]>`
    })

    // Replace long base64 strings (that are not part of a data URL)
    result = result.replace(base64Regex, match => {
      const uuid = generateUUID()
      longDataMap.value.set(uuid, match)

      return `<long_data[${uuid}]>`
    })

    return result
  }

  function restoreLongData(input: string): string {
    return input.replace(/<long_data\[([a-zA-Z0-9-]+)\]>/g, (match, uuid) => {
      return longDataMap.value.get(uuid) ?? match
    })
  }

  return {
    replaceLongData,
    restoreLongData,
    clear,
  }
}
