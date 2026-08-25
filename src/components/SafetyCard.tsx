const RESOURCES = [
  { label: '자살예방상담전화', value: '1393' },
  { label: '정신건강 위기상담전화', value: '1577-0199' },
  { label: '청소년전화', value: '1388' },
]

export function SafetyCard({ message, onRestart }: { message: string; onRestart: () => void }) {
  return (
    <>
      <div className="safety-card">
        <div className="safety-title">잠깐, 이건 꼭 전할게요</div>
        <div className="safety-body">{message}</div>
        {RESOURCES.map((r) => (
          <div className="safety-resource" key={r.value}>
            <strong>{r.label}</strong>
            <span>{r.value}</span>
          </div>
        ))}
      </div>
      <button className="restart-btn" onClick={onRestart} type="button">
        처음으로 돌아갈게요
      </button>
    </>
  )
}
