import { expect, jest, test } from '@jest/globals'
import { createRef } from 'react'
import { AppState, defaultSettings } from './AppState'
import { appStateReducer } from './appStateReducer'
import { parseYaml } from '../renderPreview/convertYaml'
import { analyzeDocument } from '../statistics/textStatistics'
import { getReadabilityScores } from '../statistics/readability'

jest.mock('../renderPreview/scrolling', () => ({ clearPreview: () => undefined, refreshEditor: () => undefined }))

const initialState = (): AppState => ({
  doc: { md: 'The cat sat on the mat.', ...parseYaml('The cat sat on the mat.'), html: '', fileDirty: false },
  statisticsOpen: true, metaEditorOpen: false, settings: defaultSettings,
  split: 'onlyEditor', paginated: false, previewDivRef: createRef()
})

test('toggling statistics preserves the document and other view state', () => {
  const state = initialState()
  const hidden = appStateReducer(state, { type: 'toggleStatistics' })
  expect(hidden.statisticsOpen).toBe(false)
  expect(hidden.doc).toBe(state.doc)
  expect(hidden.metaEditorOpen).toBe(state.metaEditorOpen)
  expect(appStateReducer(hidden, { type: 'toggleStatistics' }).statisticsOpen).toBe(true)
})

test('closing metadata editing keeps serialized source, body counts, and FK aligned', () => {
  const state = initialState()
  state.doc.meta = { title: 'Biogeographical' }
  state.doc.bodyMd = '\n\nThe cat sat on the mat.\n'
  const updated = appStateReducer(state, { type: 'closeMetaEditorAndSetMd' })
  expect(updated.doc.bodyMd).toBe(parseYaml(updated.doc.md).bodyMd)
  const document = analyzeDocument(updated.doc.bodyMd)
  expect(document.statistics.words).toBe(6)
  expect(getReadabilityScores(document)).toEqual(getReadabilityScores(analyzeDocument('The cat sat on the mat.')))
  expect(updated.doc.fileDirty).toBe(true)
})
