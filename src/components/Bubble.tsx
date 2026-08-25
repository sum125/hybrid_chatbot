import { useState } from 'react'
import type { Role } from '../types'

function AiAvatar() {
  return <img className="msg-avatar" src="/otter-avatar.png" alt="" aria-hidden="true" />
}

export function Bubble({
  role,
  children,
  editable,
  onEditConfirm,
}: {
  role: Role
  children: string
  editable?: boolean
  onEditConfirm?: (newText: string) => void
}) {
  const [isEditing, setIsEditing] = useState(false)
  const [draft, setDraft] = useState(children)

  function confirm() {
    const trimmed = draft.trim()
    if (trimmed && onEditConfirm) {
      onEditConfirm(trimmed)
    }
    setIsEditing(false)
  }

  if (isEditing) {
    return (
      <div className="bubble-row from-user bubble-row-editing">
        <div className="bubble-edit">
          <button
            type="button"
            className="bubble-edit-cancel"
            onClick={() => {
              setDraft(children)
              setIsEditing(false)
            }}
          >
            ✕ 수정 취소
          </button>
          <div className="bubble-edit-row">
            <textarea
              className="bubble-edit-input"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={1}
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  confirm()
                }
              }}
            />
            <button type="button" className="bubble-edit-send" onClick={confirm} aria-label="수정 완료">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
                <path
                  d="M5 12h14M13 6l6 6-6 6"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className={`bubble-row from-${role === 'ai' ? 'ai' : 'user'}`}>
      {role === 'ai' && <AiAvatar />}
      {editable && (
        <button
          type="button"
          className="bubble-edit-trigger"
          onClick={() => {
            setDraft(children)
            setIsEditing(true)
          }}
          aria-label="메시지 수정"
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
            <path
              d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      )}
      <div className={`bubble ${role === 'ai' ? 'ai' : 'user'}`}>{children}</div>
    </div>
  )
}

export function TypingBubble() {
  return (
    <div className="bubble-row from-ai">
      <AiAvatar />
      <div className="bubble ai typing">
        <span />
        <span />
        <span />
      </div>
    </div>
  )
}
