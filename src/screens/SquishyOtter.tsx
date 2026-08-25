import { useEffect, useRef, useState } from 'react'

// 마우스를 끄는 방향으로 쫀득하게 늘어났다가, 손을 떼면 통통 튕기며 원래 모양으로 돌아오는 스프링 물리.
// stretch > 0: 끄는 방향으로 길게 늘어나고, 수직 방향으로 얇아짐 (부피 보존 느낌)
const STIFFNESS = 0.22
const DAMPING = 0.78
const MIN_STRETCH = 0.15 // 누르기만 해도 살짝 쫀득하게
const MAX_STRETCH = 0.9
const DRAG_RANGE = 180 // 이만큼 끌면 MAX_STRETCH에 도달
const POS_STIFFNESS = 0.18
const POS_DAMPING = 0.72
const MAX_POS_OFFSET = 60 // 커서를 따라가는 최대 이동 거리(px)

const SQUISH_SOUND_URL = '/squishy.mp3'
const SOUND_BASE_VOLUME = 0.5
const SOUND_MAX_VOLUME = 0.9
const SOUND_MIN_RATE = 0.9 // 살짝만 눌렀을 때 재생 속도(=음높이)
const SOUND_MAX_RATE = 1.65 // 세게/많이 늘렸을 때 재생 속도

export default function SquishyOtter({ onBack }: { onBack: () => void }) {
  const otterRef = useRef<HTMLImageElement>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const mutedRef = useRef(false)
  const [muted, setMuted] = useState(false)

  const stretchRef = useRef(0)
  const stretchVelRef = useRef(0)
  const stretchTargetRef = useRef(0)
  const angleRef = useRef(0) // 라디안. 끄는 방향으로 늘어나는 축

  const posXRef = useRef(0)
  const posYRef = useRef(0)
  const posVelXRef = useRef(0)
  const posVelYRef = useRef(0)
  const posTargetXRef = useRef(0)
  const posTargetYRef = useRef(0)

  const isPressedRef = useRef(false)
  const pressStartRef = useRef({ x: 0, y: 0 })
  const rafRef = useRef(0)

  useEffect(() => {
    const el = otterRef.current
    if (!el) return

    const audio = new Audio(SQUISH_SOUND_URL)
    audio.preload = 'auto'
    audioRef.current = audio

    const tick = () => {
      stretchVelRef.current += (stretchTargetRef.current - stretchRef.current) * STIFFNESS
      stretchVelRef.current *= DAMPING
      stretchRef.current += stretchVelRef.current

      posVelXRef.current += (posTargetXRef.current - posXRef.current) * POS_STIFFNESS
      posVelXRef.current *= POS_DAMPING
      posXRef.current += posVelXRef.current

      posVelYRef.current += (posTargetYRef.current - posYRef.current) * POS_STIFFNESS
      posVelYRef.current *= POS_DAMPING
      posYRef.current += posVelYRef.current

      const s = stretchRef.current
      const along = 1 + s
      const across = 1 - s * 0.6
      const deg = (angleRef.current * 180) / Math.PI

      el.style.transform =
        `translate(${posXRef.current}px, ${posYRef.current}px) ` +
        `rotate(${deg}deg) scale(${along}, ${across}) rotate(${-deg}deg)`

      // 누르는 강도(stretch)에 맞춰 재생 속도(=음높이)와 음량을 실시간으로 조절.
      // 세게/오래 누를수록 더 높고 크게, 살짝 누르면 낮고 작게.
      if (isPressedRef.current && !mutedRef.current) {
        const intensity = Math.min(Math.max(s, 0) / MAX_STRETCH, 1)
        audio.playbackRate = SOUND_MIN_RATE + intensity * (SOUND_MAX_RATE - SOUND_MIN_RATE)
        audio.volume = SOUND_BASE_VOLUME + intensity * (SOUND_MAX_VOLUME - SOUND_BASE_VOLUME)
      }

      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(rafRef.current)
      audio.pause()
    }
  }, [])

  function handlePointerDown(e: React.PointerEvent<HTMLImageElement>) {
    isPressedRef.current = true
    pressStartRef.current = { x: e.clientX, y: e.clientY }
    stretchTargetRef.current = MIN_STRETCH
    ;(e.target as HTMLElement).setPointerCapture(e.pointerId)

    const audio = audioRef.current
    if (audio && !mutedRef.current) {
      audio.currentTime = 0
      audio.loop = true
      audio.playbackRate = SOUND_MIN_RATE
      audio.volume = SOUND_BASE_VOLUME
      audio.play().catch(() => {}) // 자동재생 정책으로 실패해도 UX엔 영향 없음
    }
  }

  function handlePointerMove(e: React.PointerEvent<HTMLImageElement>) {
    if (!isPressedRef.current) return
    const dx = e.clientX - pressStartRef.current.x
    const dy = e.clientY - pressStartRef.current.y
    const dist = Math.hypot(dx, dy)

    if (dist > 1) angleRef.current = Math.atan2(dy, dx)
    const amount = MIN_STRETCH + Math.min(dist / DRAG_RANGE, 1) * (MAX_STRETCH - MIN_STRETCH)
    stretchTargetRef.current = amount

    const clampedDist = Math.min(dist, MAX_POS_OFFSET)
    const scale = dist > 0 ? clampedDist / dist : 0
    posTargetXRef.current = dx * scale * 0.5
    posTargetYRef.current = dy * scale * 0.5
  }

  function handlePointerUp() {
    if (!isPressedRef.current) return
    isPressedRef.current = false
    stretchTargetRef.current = 0 // 스프링이 알아서 통통 튕기며 원래 모양으로 수렴
    posTargetXRef.current = 0
    posTargetYRef.current = 0

    const audio = audioRef.current
    if (audio) {
      audio.loop = false
      audio.pause()
    }
  }

  function handleToggleMute() {
    mutedRef.current = !mutedRef.current
    setMuted(mutedRef.current)
    if (mutedRef.current) audioRef.current?.pause()
  }

  return (
    <div className="squish-page">
      <button type="button" className="home-btn squish-back" onClick={onBack} aria-label="돌아가기">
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
        className="home-btn squish-mute"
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

      <div className="squish-copy">
        <p className="squish-eyebrow">말랑말랑 놀아주기</p>
        <h1 className="squish-title">꾹 누르고 당겨보세요</h1>
        <p className="squish-sub">끄는 방향으로 쭉 늘어났다가, 손을 떼면 통통 튕겨 돌아와요.</p>
      </div>

      <div className="squish-stage">
        <img
          ref={otterRef}
          className="squish-otter"
          src="/otter-avatar.png"
          alt="말랑한 해달"
          draggable={false}
          onDragStart={(e) => e.preventDefault()}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        />
        <div className="squish-shadow" />
      </div>
    </div>
  )
}
