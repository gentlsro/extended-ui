export type IWysiwygEmits = {
  (e: 'update:modelValue', value: string): void
  (e: 'update:files', files: Array<File | IFile | FileModel> | null): void
  (e: 'submit', payload: { content: any }): void
  (e: 'blur'): void
}
