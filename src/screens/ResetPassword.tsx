import { useState } from 'react'
import { updatePassword } from '../profile'

export default function ResetPassword({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [done, setDone] = useState(false)

  async function handleSubmit() {
    if (!password || isSubmitting) return
    if (password !== confirm) {
      setError('비밀번호가 서로 달라요')
      return
    }
    setError(null)
    setIsSubmitting(true)
    const { error } = await updatePassword(password)
    setIsSubmitting(false)

    if (error) {
      setError(error.message)
      return
    }
    setDone(true)
  }

  return (
    <div className="reset-page">
      <div className="reset-card">
        {done ? (
          <>
            <p className="onboarding-eyebrow">완료</p>
            <h1 className="onboarding-title">비밀번호가 바뀌었어요</h1>
            <button type="button" className="welcome-start reset-submit" onClick={onDone}>
              계속하기
            </button>
          </>
        ) : (
          <>
            <p className="onboarding-eyebrow">비밀번호 재설정</p>
            <h1 className="onboarding-title">새 비밀번호를 입력해주세요</h1>
            <div className="onboarding-nickname-block">
              <label className="onboarding-field-label" htmlFor="reset-password">
                새 비밀번호
              </label>
              <input
                id="reset-password"
                className="onboarding-input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="6자 이상"
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSubmit()
                }}
              />
              <label className="onboarding-field-label" htmlFor="reset-password-confirm">
                새 비밀번호 확인
              </label>
              <input
                id="reset-password-confirm"
                className="onboarding-input"
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="한 번 더 입력"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSubmit()
                }}
              />
              {error && <p className="onboarding-error">{error}</p>}
              <button
                type="button"
                className="welcome-start reset-submit"
                disabled={!password || !confirm || isSubmitting}
                onClick={handleSubmit}
              >
                {isSubmitting ? '잠시만요…' : '비밀번호 바꾸기'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
