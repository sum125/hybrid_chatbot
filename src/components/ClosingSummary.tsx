import type { SummaryPayload } from '../types'

export function ClosingSummary({ summary, onRestart }: { summary: SummaryPayload; onRestart: () => void }) {
  const aiGuesses = summary.emotions.filter((e) => e !== summary.userDefinedEmotion)

  return (
    <>
      <div className="summary-card">
        <div className="summary-eyebrow">오늘의 기록</div>

        {summary.userDefinedEmotion && (
          <div className="summary-block">
            <div className="summary-label">네가 정의한 감정</div>
            <div className="summary-emotions">
              <span className="summary-emotion-tag summary-emotion-tag--mine">{summary.userDefinedEmotion}</span>
            </div>
          </div>
        )}

        <div className="summary-block">
          <div className="summary-label">{summary.userDefinedEmotion ? 'AI가 짐작했던 감정' : '오늘의 감정'}</div>
          <div className="summary-emotions">
            {(summary.userDefinedEmotion ? aiGuesses : summary.emotions).map((e) => (
              <span className="summary-emotion-tag" key={e}>
                {e}
              </span>
            ))}
          </div>
        </div>

        <div className="summary-block">
          <div className="summary-label">함께 짚어본 것</div>
          <div className="summary-value">{summary.cause}</div>
        </div>

        <div className="summary-oneline">{summary.one_line}</div>
      </div>
      <button className="restart-btn" onClick={onRestart} type="button">
        다음에 또 이어서 쓸게요
      </button>
    </>
  )
}
