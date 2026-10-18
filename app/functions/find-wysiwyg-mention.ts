// Types
import type { IWysiwygMention } from '../types/wysiwyg-mention.type'

/**
 * The mention setup of a mention type: a mention of its own, or a section of a grouped picker (which has no trigger
 * of its own, so its chips show no trigger character)
 */
export function findWysiwygMention(mentions: IWysiwygMention[], type: string | undefined) {
  for (const mention of mentions) {
    if (mention.type === type) {
      return mention
    }

    const section = mention.sections?.find(item => item.type === type)

    if (section) {
      return { ...section, char: '' } as IWysiwygMention
    }
  }
}
