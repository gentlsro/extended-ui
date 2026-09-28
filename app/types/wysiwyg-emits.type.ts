export type IWysiwygEmits = {
  (e: 'update:modelValue', value: string): void
  (e: 'submit', payload: { content: any }): void
  (e: 'blur'): void
}
