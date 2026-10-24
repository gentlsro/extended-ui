export type IMonacoMentionOption = {
  id: string

  /** Name shown and filtered by in the completion widget */
  label: string

  /** Shown next to the label (for example the option's group) */
  detail?: string
}

export type IMonacoMention = {
  /** Single character that opens the completion widget (for example `@`) */
  char: string

  /**
   * Options offered after the character, in the order they are shown
   *
   * Read each time the widget opens, so they can be built lazily
   */
  getOptions: () => IMonacoMentionOption[]

  /** Text inserted on accept; it replaces the character and what was typed after it */
  serialize: (option: IMonacoMentionOption) => string
}
