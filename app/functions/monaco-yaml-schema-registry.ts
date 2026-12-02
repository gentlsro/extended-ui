type IYamlSchema = Record<string, unknown>

function buildSchemaList(registrations: Map<string, Set<IYamlSchema>>) {
  return Array.from(registrations, ([modelUri, schemas]) => ({
    uri: `${modelUri}.schema.json`,
    fileMatch: [modelUri],
    schema: Array.from(schemas).at(-1)!,
  }))
}

export function createMonacoYamlSchemaRegistry(publish: (schemas: ReturnType<typeof buildSchemaList>) => void) {
  const registrations = new Map<string, Set<IYamlSchema>>()

  return (modelUri: string, schema: IYamlSchema) => {
    // The worker needs plain JSON. Each editor owns its snapshot even when two editors share a model.
    const snapshot = JSON.parse(JSON.stringify(schema)) as IYamlSchema
    const entries = registrations.get(modelUri) ?? new Set<IYamlSchema>()
    entries.add(snapshot)
    registrations.set(modelUri, entries)
    publish(buildSchemaList(registrations))

    return () => {
      if (entries.delete(snapshot)) {
        if (!entries.size) {
          registrations.delete(modelUri)
        }
        publish(buildSchemaList(registrations))
      }
    }
  }
}
