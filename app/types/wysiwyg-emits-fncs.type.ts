export type IWysiwygEmitsFncs = {
  submit: (payload: { content: any }) => void
  /** `event`: the editor's focus event (its `relatedTarget` takes the focus) */
  blur: (event?: FocusEvent) => void
}
