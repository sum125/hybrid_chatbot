import { useRef, useState } from 'react'
import { FloatScene, type FloatSceneHandle } from '../components/FloatScene'

export default function FloatTogether({ onBack }: { onBack: () => void }) {
  const sceneRef = useRef<FloatSceneHandle>(null)
  const [muted, setMuted] = useState(false)

  const handleToggleMute = () => {
    sceneRef.current?.toggleMute()
    setMuted(sceneRef.current?.isMuted() ?? false)
  }

  return (
    <div className="float-page">
      <div className="float-scene-bg">
        <FloatScene ref={sceneRef} className="float-scene" />
      </div>

      <button type="button" className="home-btn float-back" onClick={onBack} aria-label="돌아가기">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
          <path
            d="M15 5L8 12L15 19"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      <button
        type="button"
        className="home-btn float-mute"
        onClick={handleToggleMute}
        aria-label={muted ? '소리 켜기' : '소리 끄기'}
        aria-pressed={muted}
      >
        {muted ? (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <path
              d="M4 9v6h4l5 4V5L8 9H4Z"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        ) : (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <path
              d="M4 9v6h4l5 4V5L8 9H4Z"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        )}
      </button>

      <div className="float-copy">
        <p className="float-eyebrow">함께 떠다니기</p>
        <h1 className="float-title">
          어떤 순간에도,
          <br />
          혼자 떠내려가지 않게
        </h1>
        <p className="float-sub">
          해달은 잠들 때 서로 손을 붙잡고, 물살에 떠내려가지 않게 함께 떠 있어요.
          <br />
          지금은 아무 말 안 해도 괜찮아요 — 잠깐, 그냥 같이 떠 있어볼까요.
        </p>
      </div>
    </div>
  )
}