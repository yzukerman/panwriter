import { useEffect, useMemo, useState } from 'react'
import { analyzeDocument, DocumentStatistics, getSelectionStatistics, TextRange, TextStatistics } from '../../statistics/textStatistics'
import './StatisticsBar.css'
import { formatReadabilityGrade, getReadabilityScores, ReadabilityScores } from '../../statistics/readability'

interface Props {
  markdown: string;
  sourceOffset?: number;
  ranges: readonly TextRange[];
}

const counts = (statistics: TextStatistics) =>
  `${statistics.words.toLocaleString()} ${statistics.words === 1 ? 'word' : 'words'} · `
  + `${statistics.characters.toLocaleString()} ${statistics.characters === 1 ? 'character' : 'characters'}`

const details = (statistics: TextStatistics) =>
  `${statistics.charactersWithoutWhitespace.toLocaleString()} characters without whitespace; `
  + `${statistics.sentences.toLocaleString()} sentences; ${statistics.paragraphs.toLocaleString()} paragraphs`

export const StatisticsBar = ({ markdown, ranges, sourceOffset = 0 }: Props) => {
  const [analysis, setAnalysis] = useState<{ markdown: string; sourceOffset: number; document: DocumentStatistics; readability: ReadabilityScores | null }>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const document = analyzeDocument(markdown, sourceOffset)
        setAnalysis({ markdown, sourceOffset, document, readability: getReadabilityScores(document) })
        setFailed(false)
      } catch {
        // A parser/plugin error must never interrupt editing or discard source.
        setFailed(true)
      }
    }, 120)
    return () => clearTimeout(timer)
  }, [markdown, sourceOffset])

  const selection = useMemo(() => analysis?.markdown === markdown && analysis.sourceOffset === sourceOffset && ranges.some(range => range.from !== range.to)
    ? getSelectionStatistics(analysis.document, ranges, markdown.length + sourceOffset)
    : undefined, [analysis, markdown, ranges, sourceOffset])

  return (
    <div className='statisticsbar' role='group' aria-label='Text statistics' aria-busy={!failed && (analysis?.markdown !== markdown || analysis?.sourceOffset !== sourceOffset)}>
      { failed ? 'Statistics unavailable' : analysis ? <>
        <span tabIndex={0} title={details(analysis.document.statistics)}
          aria-label={`Document: ${counts(analysis.document.statistics)}; ${details(analysis.document.statistics)}`}>
          {counts(analysis.document.statistics)}
        </span>
        <span tabIndex={0}
          title='Document Flesch–Kincaid US grade estimate for English only. Reading ease below 30 shows College graduate; 30–50 shows College; above 50 shows a numeric grade. Uses approximate syllables; short text, names, and acronyms can be misleading. Accents are normalized and words containing numbers omitted. Unavailable for unsupported spelling.'
          aria-label={`Document Flesch–Kincaid grade estimate, English only: ${analysis.readability === null ? 'unavailable' : formatReadabilityGrade(analysis.readability)}`}>
          FK grade (English): {formatReadabilityGrade(analysis.readability)}
        </span>
        <span tabIndex={0}
          title='Document Flesch Reading Ease estimate for English only. Higher means easier, typically 0–100; negative scores are shown as zero and values above 100 are retained. Uses the same approximate syllables and number exclusions as FK grade.'
          aria-label={`Document FK reading ease estimate, English only: ${analysis.readability === null ? 'unavailable' : analysis.readability.readingEase.toFixed(1)}`}>
          FK reading ease: {analysis.readability === null ? '—' : analysis.readability.readingEase.toFixed(1)}
        </span>
        { selection ? <span tabIndex={0} title={details(selection)} aria-label={`Selected: ${counts(selection)}; ${details(selection)}`}>
          Selected: {counts(selection)}
        </span> : null }
      </> : 'Calculating…' }
    </div>
  )
}
