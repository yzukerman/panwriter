import { parseYaml, serializeMetaToMd } from './convertYaml'
import { Doc } from '../appState/AppState'
import { expect, jest, test } from '@jest/globals'

test('plain Markdown remains unchanged when parsing', () => {
  const md = '# Heading\n\nUnicode café 📝 and **Markdown**.\n'
  expect(parseYaml(md)).toEqual({ yaml: '', bodyMd: md, meta: {} })
})

test('front matter is separated from document body', () => {
  const parsed = parseYaml('---\ntitle: My draft\noutput: html\n---\n\n# Body\n')
  expect(parsed.meta).toEqual({ title: 'My draft', output: 'html' })
  expect(parsed.bodyMd).toBe('\n\n# Body\n')
})

test('invalid YAML remains editable source rather than disappearing', () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  try {
    const md = '---\ntitle: [broken\n---\nBody'
    expect(parseYaml(md)).toEqual({ yaml: '', bodyMd: md, meta: {} })
  } finally {
    warn.mockRestore()
  }
})

test('metadata serialization preserves values and Markdown body', () => {
  const doc: Doc = {
    md: '', yaml: '', html: '', fileDirty: false,
    meta: { title: 'A: draft', output: 'html' }, bodyMd: '# Body\n\n**Keep formatting**'
  }
  const parsed = parseYaml(serializeMetaToMd(doc))
  expect(parsed.meta).toEqual(doc.meta)
  expect(parsed.bodyMd.trim()).toBe(doc.bodyMd)
})


test.each([
  '---\n---\nBody',
  '---\r\ntitle: Draft\r\n---\r\nBody',
  '\uFEFF---\ntitle: Draft\n...\nBody',
])('body remains an exact suffix for source selection mapping: %s', md => {
  const { bodyMd } = parseYaml(md)
  expect(bodyMd.trim()).toBe('Body')
  expect(md.slice(md.length - bodyMd.length)).toBe(bodyMd)
})

test('sequence YAML remains prose', () => {
  const md = '---\n- item\n---\nBody'
  expect(parseYaml(md).bodyMd).toBe(md)
})

test('null YAML is treated as empty metadata', () => {
  expect(parseYaml('---\nnull\n---\nBody')).toEqual({ yaml: 'null', bodyMd: '\nBody', meta: {} })
})
