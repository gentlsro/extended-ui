export type IMonacoAbbreviation = {
  /** Short text typed in the editor (for example `bbg`) */
  trigger: string

  /**
   * Snippet inserted on accept.
   * Supports Monaco placeholders (`$1`, `${1:default}`, `$0`).
   */
  expansion: string

  /** Name shown in the suggest widget (for example `Building Block Get`) */
  label?: string
}
