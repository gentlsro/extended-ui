import type { Extension } from '@tiptap/vue-3'
import type { AllowedComponentProps, CSSProperties } from 'vue'
import type { ClientRectObject } from '@floating-ui/dom'

import type { IWysiwygProps } from '../types/wysiwyg-props.type'
import type { IWysiwygEmitsFncs } from '../types/wysiwyg-emits-fncs.type'
import type { IWysiwygMention } from '../types/wysiwyg-mention.type'

import { waitForImageUploads } from '../functions/wysiwyg-image-uploads'

import type { IListExposed } from '#layers/ui/app/components/List/functions/list-get-exposed'

type IPayload = {
  wysiwygId?: string
  wysiwygProps?: IWysiwygProps
}

export const WYSIWYG_INJECTION_KEY: InjectionKey<string> = Symbol('wysiwyg')

function createStore(injectionKey?: string) {
  const injectionState = createInjectionState((payload?: IPayload) => {
    const { wysiwygProps } = payload ?? {}

    const instance = getCurrentInstance()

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

    // The toolbar offers files and images only when the editor takes them
    const allowFiles = computed(() => !!wysiwygProps?.allowFiles)
    const allowImages = computed(() => !!wysiwygProps?.image)

    const mentionListEl = ref<IListExposed>()
    const preMentionId = ref<string>()
    const mentionActive = ref<IWysiwygMention>()
    const mentionClass = ref<ClassType>()
    const mentionStyle = ref<CSSProperties>()
    const mentionSearch = ref<string>()
    const mentionRect = ref<() => ClientRectObject>()

    const mentionByChar = computed(() => {
      return Object.fromEntries((mentions.value ?? []).map(mention => [mention.char, mention]))
    })

    const wysiwygPayload = computed(() => {
      return {
        ...wysiwygProps,
        model,
        getWysiwygStore: () => returnedData,
        onSubmit: submit,
        onBlur: event => emits.value.blur(event),
      } as IUseWysiwygPayload
    })

    const { editor, staticHtml, commit } = useWysiwyg(wysiwygPayload.value)

    /** `undefined` when no image is uploading. The model holds the uploaded images once it resolves with `true` */
    function settleUploads() {
      const uploaded = editor.value && waitForImageUploads(editor.value)

      return uploaded?.then(isUploaded => {
        if (isUploaded) {
          commit()
        }

        return isUploaded
      })
    }

    let isSubmitting = false

    // Not sent when an image failed: the image says so and offers a retry
    async function submit() {
      if (isSubmitting) {
        return
      }

      const uploaded = settleUploads()

      if (uploaded) {
        isSubmitting = true
        const isUploaded = await uploaded
        isSubmitting = false

        if (!isUploaded || editor.value?.isDestroyed) {
          return
        }

        // (the parent's model follows the committed value)
        await nextTick()
      }

      emits.value.submit({ content: model.value })
    }

    watch(readonly, newVal => {
      if (editor.value) {
        editor.value.setOptions({ editable: !newVal })
      }
    })

    const emits = ref<IWysiwygEmitsFncs>({
      submit: _ => {},
      blur: () => {},
    })

    const returnedData = {
      isFocused,
      model,
      isEditable,
      allowFiles,
      allowImages,
      files,

      contentType,
      extensions,
      mentions,
      commandBtnProps,
      modifiers,

      mentionListEl,
      preMentionId,
      mentionActive,
      mentionClass,
      mentionStyle,
      mentionSearch,
      mentionRect,
      mentionByChar,
      mentionsConfig,

      editor,
      staticHtml,
      commit,
      settleUploads,
      emitOnBlur: wysiwygProps?.emitOnBlur,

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
