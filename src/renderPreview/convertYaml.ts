import jsYaml from 'js-yaml'
import { Doc, Meta } from '../appState/AppState'

// Keep the body as an exact suffix so editor selections can use its source offset.
const yamlFrontRe = /^(?:\uFEFF)?---[ \t]*\r?\n([\s\S]*?)^(?:---|\.\.\.)[ \t]*(?=\r?$)/m

export const parseYaml = (md: string) => {
  const match = yamlFrontRe.exec(md)
  if (match?.index === 0) {
    try {
      const data = jsYaml.load(match[1], { schema: jsYaml.JSON_SCHEMA })
      if (data == null || (typeof data === 'object' && !Array.isArray(data))) {
        return { yaml: match[1].replace(/\r?\n$/, ''), bodyMd: md.slice(match[0].length), meta: (data || {}) as Meta }
      }
    } catch (error) {
      console.warn('Could not parse YAML', (error as Error).message)
    }
  }
  return { yaml: '', bodyMd: md, meta: {} as Meta }
}

export const serializeMetaToMd = (doc: Doc): string => {
  const { meta, bodyMd } = doc
  const yamlStr = Object.keys(meta).length > 0
    ? jsYaml.dump(meta, {skipInvalid: true})
    : ''
  return (yamlStr ? '---\n' + yamlStr + '---\n\n' : '') + bodyMd.trim()
}
