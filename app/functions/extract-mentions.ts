// Types
import type { MentionAttrs } from '../nodes/wysiwyg-mention.node'

// Store
import type { useWysiwygStore } from '../stores/wysiwyg.store'

export type IWysiwygExtractedMention = Pick<MentionAttrs, 'id' | 'label' | 'mentionType'>

export function extractMentions(payload: {
  getStore: () => ReturnType<typeof useWysiwygStore>
}): IWysiwygExtractedMention[] {
  const { editor } = payload.getStore()

  if (!editor.value) {
    return []
  }

  const mentions: IWysiwygExtractedMention[] = []

  editor.value.state.doc.descendants(node => {
    if (node.type.name !== 'mention') {
      return
    }

    const { id, label, mentionType } = node.attrs

    if (!id || !mentionType) {
      return
    }

    mentions.push({
      id: String(id),
      label: String(label ?? id),
      mentionType: String(mentionType),
    })
  })

  return mentions
}
