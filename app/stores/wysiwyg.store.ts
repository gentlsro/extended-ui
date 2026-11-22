import type { Extension } from '@tiptap/vue-3'
import type { AllowedComponentProps, CSSProperties } from 'vue'
import type { ClientRectObject } from '@floating-ui/dom'

// Types
import type { IWysiwygProps } from '../types/wysiwyg-props.type'
import type { IWysiwygEmitsFncs } from '../types/wysiwyg-emits-fncs.type'
import type { IWysiwygMention } from '../types/wysiwyg-mention.type'

// Constants
import { WYSIWYG_MENU_COMMANDS } from '../constants/wysiwyg-menu-commands'

// Components
import type List from '#layers/ui/app/components/List/List.vue'

type IPayload = {
  wysiwygId?: string
  wysiwygProps?: IWysiwygProps
}

export const WYSIWYG_INJECTION_KEY: InjectionKey<string> = Symbol('wysiwyg')

function createStore(injectionKey?: string) {
  const injectionState = createInjectionState((payload?: IPayload) => {
    const { wysiwygProps } = payload ?? {}

    // Utils
    const instance = getCurrentInstance()

    // Layout
    const isFocused = ref(false)

    const model = initRef({
      propName: 'modelValue',
      instance,
      props: wysiwygProps,
      defaultValue: undefined,
    }) as Ref<any>

    const contentType = initRef({
      propName: 'contentType',
      instance,
      props: wysiwygProps,
      defaultValue: 'html',
    }) as Ref<string>

    const extensions = initRef({
      propName: 'extensions',
      instance,
      props: wysiwygProps,
      defaultValue: [],
    }) as Ref<Extension[]>

    const commandBtnProps = initRef({
      propName: 'commandBtnProps',
      instance,
      props: wysiwygProps,
      defaultValue: {},
    }) as Ref<Partial<IBtnProps> & AllowedComponentProps>

    const readonly = initRef({
      propName: 'readonly',
      instance,
      props: wysiwygProps,
      defaultValue: false,
    }) as Ref<boolean>

    const modifiers = initRef({
      propName: 'modifiers',
      instance,
      props: wysiwygProps,
      defaultValue: {},
    }) as Ref<IWysiwygProps['modifiers']>

    const mentions = initRef({
      propName: 'mentions',
      instance,
      props: wysiwygProps,
      defaultValue: [],
    }) as Ref<IWysiwygMention[]>

    const files = initRef({
      propName: 'files',
      instance,
      props: wysiwygProps,
      defaultValue: null,
    }) as Ref<Array<File | IFile | FileModel> | null>

    const mentionsConfig = initRef({
      propName: 'mentionsConfig',
      instance,
      props: wysiwygProps,
      defaultValue: {},
    }) as Ref<{
      resolve?: boolean
      replace?: boolean
      onReplace?: (html: string) => void
    }>

    const isEditable = computed(() => {
      return !readonly.value
    })

    // Mentions
    const mentionListEl = ref<InstanceType<typeof List>>()
    const preMentionId = ref<string>()
    const mentionActive = ref<IWysiwygMention>()
    const mentionClass = ref<ClassType>()
    const mentionStyle = ref<CSSProperties>()
    const mentionSearch = ref<string>()
    const mentionRect = ref<() => ClientRectObject>()

    const mentionByChar = computed(() => {
      return keyBy(mentions.value, 'char')
    })

    // Editor
    const wysiwygPayload = computed(() => {
      return {
        ...wysiwygProps,
        model,
        getWysiwygStore: () => returnedData,
        onSubmit: () => emits.value.submit({ content: model.value }),
        onBlur: event => emits.value.blur(event),
      } as IUseWysiwygPayload
    })

    const { editor, commit } = useWysiwyg(wysiwygPayload.value)

    watch(readonly, newVal => {
      if (editor.value) {
        editor.value.setOptions({ editable: !newVal })
      }
    })

    // Emits
    const emits = ref<IWysiwygEmitsFncs>({
      submit: _ => {},
      blur: () => {},
    })

    const returnedData = {
      // State
      isFocused,
      model,
      isEditable,
      files,

      // Config
      contentType,
      extensions,
      mentions,
      commandBtnProps,
      modifiers,

      // Mentions
      mentionListEl,
      preMentionId,
      mentionActive,
      mentionClass,
      mentionStyle,
      mentionSearch,
      mentionRect,
      mentionByChar,
      mentionsConfig,

      // Editor
      editor,
      commit,

      // Emits
      emits,
    }

    return returnedData
  }, { injectionKey })

  return injectionState
}

export function useWysiwygStore(payload?: IPayload) {
  const injectionKey = payload?.wysiwygId ?? injectLocal(WYSIWYG_INJECTION_KEY)
  const [useProvideWysiwygStore, useConsumeWysiwygStore] = createStore(injectionKey)!

  return useConsumeWysiwygStore() ?? useProvideWysiwygStore(payload)
}
