export function EmotionChips({
  options,
  type = 'emotion',
  onPick,
  onSkip,
}: {
  options: string[]
  type?: 'emotion' | 'detail'
  onPick: (label: string) => void
  onSkip: () => void
}) {
  return (
    <div className="chip-group">
      <div className="chip-group-label">{type === 'detail' ? '이렇게 이어볼까?' : '이런 감정 같아?'}</div>
      <div className="chip-row">
        {options.map((label) => (
          <button key={label} className="chip" onClick={() => onPick(label)} type="button">
            {label}
          </button>
        ))}
        <button className="chip ghost" onClick={onSkip} type="button">
          직접 쓸게요
        </button>
      </div>
    </div>
  )
}
