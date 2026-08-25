import { useState } from 'react'
import type { SummaryPayload } from '../types'

export function SelfDefine({
  summary,
  onConfirm,
  onContinue,
}: {
  summary: SummaryPayload
  onConfirm: (userDefinedEmotion: string) => void
  onContinue: () => void
}) {
  const [selected, setSelected] = useState<string | null>(null)
  const [showCustom, setShowCustom] = useState(false)
  const [customText, setCustomText] = useState('')

  const options =
    summary.candidate_emotions && summary.candidate_emotions.length > 0
      ? summary.candidate_emotions
      : summary.emotions

  const finalValue = (showCustom ? customText : selected ?? '').trim()

  return (
    <div className="define-card">
      <div className="define-eyebrow">오늘의 감정, 네가 정의해볼래?</div>
      <p className="define-hint">
        대화를 쭉 보고 AI가 떠올려본 단어들이야. 맞는 것 같으면 그대로 골라도 되고, 다른 말이 더 맞으면 직접 써도 돼.
      </p>

      <div className="define-chip-row">
        {options.map((e) => (
          <button
            key={e}
            type="button"
            className={`chip${selected === e && !showCustom ? ' chip-active' : ''}`}
            onClick={() => {
              setSelected(e)
              setShowCustom(false)
            }}
          >
            {e}
          </button>
        ))}
        <button
          type="button"
          className={`chip ghost${showCustom ? ' chip-active' : ''}`}
          onClick={() => setShowCustom(true)}
        >
          직접 쓸게요
        </button>
      </div>

      {showCustom && (
        <input
          className="define-input"
          value={customText}
          onChange={(e) => setCustomText(e.target.value)}
          placeholder="예: 억울함, 서운함..."
          maxLength={12}
          autoFocus
        />
      )}

      <button
        type="button"
        className="define-confirm"
        disabled={!finalValue}
        onClick={() => finalValue && onConfirm(finalValue)}
      >
        이걸로 할게요
      </button>

      <button type="button" className="define-continue" onClick={onContinue}>
        아직 할 말이 남았어요
      </button>
    </div>
  )
}