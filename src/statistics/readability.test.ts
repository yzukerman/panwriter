import { expect, test } from '@jest/globals'
import { estimateSyllables, formatReadabilityGrade, getReadabilityGrade, getReadabilityScores } from './readability'
import { analyzeDocument as analyzeBody } from './textStatistics'

import { parseYaml } from '../renderPreview/convertYaml'

const analyzeDocument = (markdown: string) => analyzeBody(parseYaml(markdown).bodyMd)

test.each([
  ['cat', 1], ['make', 1], ['table', 2], ['banana', 3],
  ['beautiful', 3], ["don't", 1], ['mother-in-law', 4], ['rhythm', 1],
] as [string, number][])('estimates English syllables in %s', (word, count) => {
  expect(estimateSyllables(word)).toBe(count)
})

test('uses the grade formula without clamping negative grades', () => {
  // Six monosyllabic words, one sentence: .39 * 6 + 11.8 - 15.59.
  expect(getReadabilityGrade(analyzeDocument('The cat sat on the mat.'))).toBeCloseTo(-1.45)
})

test('sentence boundaries affect the grade', () => {
  expect(getReadabilityGrade(analyzeDocument('The cat sat. On the mat.'))).toBeCloseTo(-2.62)
})

test('uses decoded visible Markdown and excludes hidden content', () => {
  const plain = getReadabilityGrade(analyzeDocument('The cat sat on the mat.'))
  expect(getReadabilityGrade(analyzeDocument('---\ntitle: elephants\n---\nThe **cat** sat on the [mat](https://example.com).\n\n```\ncomplicated excluded\n```\n\n$$x+y$$'))).toBe(plain)
})

test.each(['', '```\ncode\n```', '123.', 'Hello 世界.'])('unavailable for unsupported prose: %s', markdown => {
  expect(getReadabilityGrade(analyzeDocument(markdown))).toBeNull()
})

test('English prose permits accented names and numeric tokens', () => {
  expect(getReadabilityGrade(analyzeDocument('Café 42.'))).toBe(getReadabilityGrade(analyzeDocument('Cafe.')))
  expect(getReadabilityGrade(analyzeDocument('Yámana and Kawésqar lived here in 1878.'))).not.toBeNull()
})

test('dates do not suppress the grade', () => {
  expect(getReadabilityGrade(analyzeDocument('Written on 2026-12-19.'))).toBe(getReadabilityGrade(analyzeDocument('Written on.')))
})

test('decades and product names do not suppress English prose or add phantom sentences', () => {
  const plain = getReadabilityGrade(analyzeDocument('The baseball cap became popular.'))
  expect(getReadabilityGrade(analyzeDocument('The 59FIFTY baseball cap became popular. 1840s. 1950s. mid-2010s.'))).toBe(plain)
  expect(getReadabilityGrade(analyzeDocument('59FIFTY 1840s.'))).toBeNull()
})

test('reading ease shares grade inputs and preserves scores above 100', () => {
  const scores = getReadabilityScores(analyzeDocument('The cat sat on the mat.'))
  expect(scores?.grade).toBeCloseTo(-1.45)
  expect(scores?.readingEase).toBeCloseTo(116.145)
  expect(getReadabilityScores(analyzeDocument('The 59FIFTY cat sat on the mat.'))).toEqual(scores)
  expect(getReadabilityScores(analyzeDocument('123.'))).toBeNull()
})

test('reading ease clamps negative scores to zero for difficult text', () => {
  expect(getReadabilityScores(analyzeDocument('Biogeographical.'))?.readingEase).toBe(0)
})

test.each([
  [0, 'College graduate'], [29.99, 'College graduate'], [30, 'College'],
  [49.99, 'College'], [50, 'College'], [50.01, '12.3'], [100, '12.3'],
] as [number, string][])('grade label for reading ease %s is %s', (readingEase, label) => {
  expect(formatReadabilityGrade({ readingEase, grade: 12.3 })).toBe(label)
})

test('unavailable readability has no grade label', () => {
  expect(formatReadabilityGrade(null)).toBe('—')
})
