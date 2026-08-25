import { useEffect, useRef } from 'react'

export function InputBar({
  value,
  disabled,
  onChange,
  onSend,
  onPause,
  slotAbovePause,
}: {
  value: string
  disabled: boolean
  onChange: (value: string) => void
  onSend: (text: string) => void
  onPause: () => void
  slotAbovePause?: React.ReactNode
}) { 
  const taRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (taRef.current) {
      taRef.current.style.height = 'auto'
      taRef.current.style.height = `${Math.min(taRef.current.scrollHeight, 120)}px`
    }
  }, [value])

  const submit = () => {
    const trimmed = value.trim()
    if (!trimmed || disabled) return
    onSend(trimmed)
  }

  return (
    <div className="input-bar">
      <div className="input-inner">
        <textarea
          ref={taRef}
          value={value}
          placeholder="오늘은.."
          rows={1}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              submit()
            }
          }}
        />
        <button
          className="send-btn"
          disabled={disabled || !value.trim()}
          onClick={submit}
          type="button"
          aria-label="보내기"
        >
          {/* otter paw print */}
          <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor">
            <ellipse cx="12" cy="16" rx="6.4" ry="5.4" />
            <circle cx="6.6" cy="7.4" r="2.15" />
            <circle cx="11.7" cy="5" r="2.35" />
            <circle cx="16.8" cy="7.4" r="2.15" />
          </svg>
        </button>
      </div>
           
      {slotAbovePause}
      <button className="pause-link" onClick={onPause} type="button">
        잠시 멈출게요
      </button>
  
    </div>
  )
}
