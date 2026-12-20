import { DocumentStatistics, wordTokens } from './textStatistics'

// English spelling cannot determine pronunciation reliably. Keep this small
// heuristic explicit rather than treating its output as a pronunciation lookup.
export const estimateSyllables = (word: string): number => {
  return word.toLowerCase().split(/[-‐‑]/).reduce((sum, part) => {
    const letters = part.replace(/['’]/g, '')
    let count = (letters.match(/[aeiouy]+/g) || []).length
    if (letters.length > 3 && /e$/.test(letters) && !/[^aeiouy]le$/.test(letters)) count--
    return sum + Math.max(1, count)
  }, 0)
}

export interface ReadabilityScores {
  grade: number;
  readingEase: number;
}

export const formatReadabilityGrade = (scores: ReadabilityScores | null): string => {
  if (!scores) return '—'
  if (scores.readingEase < 30) return 'College graduate'
  if (scores.readingEase <= 50) return 'College'
  return scores.grade.toFixed(1)
}

/** Unrounded English estimates; null means no supported readable prose. */
export const getReadabilityScores = (document: DocumentStatistics): ReadabilityScores | null => {
  // Digit pronunciations depend on context (1840s, 59FIFTY, dates). Omit the
  // entire token from this estimate instead of inventing a pronunciation or
  // refusing an otherwise English document. Counts remain unaffected.
  const proseWords = (text: string) => wordTokens(text)
    .filter(token => /\p{L}/u.test(token) && !/\p{N}/u.test(token))
    .map(token => token.normalize('NFD').replace(/\p{M}/gu, ''))
  const tokens = document.blocks.flatMap(block => proseWords(block.text))
  const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' })
  const sentences = document.blocks.reduce((count, block) => count + Array.from(segmenter.segment(block.text))
    .filter(segment => proseWords(segment.segment).length > 0).length, 0)
  // This is a spelling check, not language detection.
  if (!tokens.length || !sentences || tokens.some(token => !/^[a-z]+(?:['’\-‐‑][a-z]+)*$/i.test(token))) return null
  const syllables = tokens.reduce((sum, token) => sum + estimateSyllables(token), 0)
  const wordsPerSentence = tokens.length / sentences
  const syllablesPerWord = syllables / tokens.length
  return {
    grade: 0.39 * wordsPerSentence + 11.8 * syllablesPerWord - 15.59,
    readingEase: Math.max(0, 206.835 - 1.015 * wordsPerSentence - 84.6 * syllablesPerWord)
  }
}

export const getReadabilityGrade = (document: DocumentStatistics): number | null =>
  getReadabilityScores(document)?.grade ?? null
