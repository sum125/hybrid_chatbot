import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { requestPasswordReset, signIn, signUp } from '../profile'
import type { OtterStageHandle } from '../components/OtterStage'


const OtterStage = lazy(() => import('../components/OtterStage').then((m) => ({ default: m.OtterStage })))
const KelpForestScene = lazy(() => import('../components/KelpForestScene').then((m) => ({ default: m.KelpForestScene })))

const MOOD_OPTIONS = [
  { id: 'tired', label: '요즘 많이 지쳐있어요' },
  { id: 'soso', label: '그냥 그럭저럭이에요' },
  { id: 'busy', label: '정신없이 바빠요' },
  { id: 'okay', label: '나쁘지 않게 지내요' },
]

// how long the exit sequence (otter turning + swimming up, card fading,
// background bleeding into the welcome screen's blue) plays before we
// actually switch screens
const EXIT_DURATION_MS = 2300

export default function Onboarding({ onDone }: { onDone: (userId: string) => void }) {
  const [step, setStep] = useState<1 | 2>(1)
  const [mood, setMood] = useState<string | null>(null)
  const [authMode, setAuthMode] = useState<'signup' | 'login'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [needsEmailConfirm, setNeedsEmailConfirm] = useState(false)
  const [forgotPassword, setForgotPassword] = useState(false)
  const [resetSent, setResetSent] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [exiting, setExiting] = useState(false)
  const [cardMounted, setCardMounted] = useState(false)

useEffect(() => {
  const t = setTimeout(() => setCardMounted(true), 2900) // otterGreet 끝나는 시점과 동일
  return () => clearTimeout(t)
}, [])
  const otterRef = useRef<OtterStageHandle>(null)

  function handleMoodPick(id: string) {
    setMood(id)
    setStep(2)
  }

  async function handleSubmit() {
    const trimmedEmail = email.trim()
    if (!trimmedEmail || !password || !mood || exiting || isSubmitting) return

    setError(null)
    setIsSubmitting(true)
    const result =
      authMode === 'signup' ? await signUp(trimmedEmail, password, mood) : await signIn(trimmedEmail, password, mood)
    setIsSubmitting(false)

    if (result.error) {
      // Supabase가 "이미 가입된 이메일" 상황에서 명시적 에러를 줄 때도 있음(이메일 확인이
      // 꺼져있는 프로젝트인 경우) — 그럴 땐 원문 메시지 대신 명확한 한국어 안내로 바꿔줌
      const isDuplicate = /already registered|already exists|already been registered/i.test(result.error.message)
      setError(isDuplicate ? '이미 가입된 이메일이에요. 로그인해주세요.' : result.error.message)
      if (isDuplicate) setAuthMode('login')
      return
    }

    // 이메일 확인이 켜져있는 프로젝트에서는, 이미 가입된 이메일로 다시 가입하려 해도
    // Supabase가 에러 없이 "성공한 척" 응답함(이메일 존재 여부가 새어나가지 않게 하려고) —
    // 이때는 user.identities가 빈 배열로 오는 걸로 구분해서 명확히 안내해줌
    if (authMode === 'signup' && result.alreadyRegistered) {
      setError('이미 가입된 이메일이에요. 로그인해주세요.')
      setAuthMode('login')
      return
    }

    if (!result.session) {
      // 이메일 확인이 켜져있는 프로젝트라면 signUp 직후엔 세션이 없음 —
      // 메일 확인 전엔 로그인 처리로 넘어가지 않고 안내만 보여줌
      setNeedsEmailConfirm(true)
      return
    }

    setExiting(true)
    otterRef.current?.turnAway(650)
    window.setTimeout(() => onDone(result.user!.id), EXIT_DURATION_MS)
  }

  async function handleForgotPassword() {
    const trimmedEmail = email.trim()
    if (!trimmedEmail || isSubmitting) return
    setError(null)
    setIsSubmitting(true)
    const { error } = await requestPasswordReset(trimmedEmail)
    setIsSubmitting(false)
    if (error) {
      setError(error.message)
      return
    }
    setResetSent(true)
  }

  return (
    <div className="onboarding-page">
      <div className="kelp-scene-bg">
        <Suspense fallback={null}>
          <KelpForestScene className="kelp-scene" />
        </Suspense>
      </div>

      {/* fades in to match the welcome screen's background as the otter
          swims away, so the two screens feel like one continuous space */}
      <div className={`onboarding-bg-fade${exiting ? ' is-exiting' : ''}`} aria-hidden="true" />

      <div className="onboarding-wrap">
        <div className={`onboarding-stage-frame${exiting ? ' is-exiting' : ''}`}>
          <Suspense fallback={null}>
            <OtterStage ref={otterRef} className="welcome-stage" settleDelayMs={2900} settleDurationMs={500} />
          </Suspense>
        </div>

       {cardMounted && (
<div className={`onboarding-card${exiting ? ' is-exiting' : ''}`}>
          <div className="onboarding-card-content">
            {step === 1 && (
              <>
                <p className="onboarding-eyebrow">해달마을</p>
                <h1 className="onboarding-title">해달마을에 오신 것을 환영합니다</h1>
                <p className="onboarding-sub">
                  이 마을의 해달들은 지치면 혼자 물속에 웅크리고,
                  <br />
                  괜찮은 날엔 물 위에 둥둥 떠 있어요.
                  <br />
                  오늘 당신은 어느 쪽에 가까운가요?
                </p>
              </>
            )}

            {step === 2 && !needsEmailConfirm && !forgotPassword && (
              <>
                <p className="onboarding-eyebrow">{authMode === 'signup' ? '회원가입' : '로그인'}</p>
                <h1 className="onboarding-title">
                  {authMode === 'signup' ? '이메일로 계정을 만들어주세요' : '이메일로 로그인해주세요'}
                </h1>
                <p className="onboarding-sub">
                  {authMode === 'signup' ? (
                    <>
                      가입하면 이 이메일로 어디서든 로그인해서
                      <br />
                      기록을 이어볼 수 있어요.
                    </>
                  ) : (
                    '가입할 때 쓴 이메일과 비밀번호를 입력해주세요.'
                  )}
                </p>
              </>
            )}

            {step === 2 && needsEmailConfirm && (
              <>
                <p className="onboarding-eyebrow">이메일 확인</p>
                <h1 className="onboarding-title">거의 다 됐어요</h1>
              </>
            )}

            {step === 2 && forgotPassword && !resetSent && (
              <>
                <p className="onboarding-eyebrow">비밀번호 재설정</p>
                <h1 className="onboarding-title">가입한 이메일을 입력해주세요</h1>
                <p className="onboarding-sub">그 주소로 비밀번호 재설정 링크를 보내드릴게요.</p>
              </>
            )}

            {step === 2 && forgotPassword && resetSent && (
              <>
                <p className="onboarding-eyebrow">메일함을 확인해주세요</p>
                <h1 className="onboarding-title">재설정 링크를 보냈어요</h1>
              </>
            )}

            {step === 1 && (
              <div className="onboarding-mood-grid">
                {MOOD_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className="onboarding-mood-btn"
                    onClick={() => handleMoodPick(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            {step === 2 && needsEmailConfirm && (
              <div className="onboarding-nickname-block">
                <p className="onboarding-nickname-label">
                  {email}로 확인 메일을 보냈어요.
                  <br />
                  메일함에서 링크를 누르면 그때부터 로그인할 수 있어요.
                </p>
                <button type="button" className="onboarding-back" onClick={() => setNeedsEmailConfirm(false)}>
                  돌아가기
                </button>
              </div>
            )}

            {step === 2 && forgotPassword && (
              <div className="onboarding-nickname-block">
                {resetSent ? (
                  <p className="onboarding-nickname-label">
                    {email}로 재설정 링크를 보냈어요.
                    <br />
                    메일함에서 링크를 눌러 새 비밀번호를 정해주세요.
                  </p>
                ) : (
                  <>
                    <label className="onboarding-field-label" htmlFor="onboarding-reset-email">
                      이메일 주소
                    </label>
                    <input
                      id="onboarding-reset-email"
                      className="onboarding-input"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleForgotPassword()
                      }}
                    />
                    {error && <p className="onboarding-error">{error}</p>}
                    <button
                      type="button"
                      className="welcome-start onboarding-submit"
                      disabled={!email.trim() || isSubmitting}
                      onClick={handleForgotPassword}
                    >
                      {isSubmitting ? '잠시만요…' : '재설정 링크 보내기'}
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="onboarding-back"
                  onClick={() => {
                    setForgotPassword(false)
                    setResetSent(false)
                    setError(null)
                  }}
                >
                  돌아가기
                </button>
              </div>
            )}

            {step === 2 && !needsEmailConfirm && !forgotPassword && (
              <div className="onboarding-nickname-block">
                <label className="onboarding-field-label" htmlFor="onboarding-email">
                  이메일 주소
                </label>
                <input
                  id="onboarding-email"
                  className="onboarding-input"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSubmit()
                  }}
                />
                <label className="onboarding-field-label" htmlFor="onboarding-password">
                  비밀번호
                </label>
                <input
                  id="onboarding-password"
                  className="onboarding-input"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="6자 이상"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSubmit()
                  }}
                />
                {error && <p className="onboarding-error">{error}</p>}
                <button
                  type="button"
                  className="welcome-start onboarding-submit"
                  disabled={!email.trim() || !password || isSubmitting}
                  onClick={handleSubmit}
                >
                  {isSubmitting ? '잠시만요…' : authMode === 'signup' ? '가입하기' : '로그인하기'}
                </button>
                {authMode === 'login' && (
                  <button
                    type="button"
                    className="onboarding-back"
                    onClick={() => {
                      setForgotPassword(true)
                      setError(null)
                    }}
                  >
                    비밀번호를 잊으셨나요?
                  </button>
                )}
                <button
                  type="button"
                  className="onboarding-back"
                  onClick={() => {
                    setAuthMode((m) => (m === 'signup' ? 'login' : 'signup'))
                    setError(null)
                  }}
                >
                  {authMode === 'signup' ? '이미 계정이 있으신가요? 로그인' : '계정이 없으신가요? 가입하기'}
                </button>
                <button type="button" className="onboarding-back" onClick={() => setStep(1)}>
                  다시 고를래요
                </button>
              </div>
            )}
          </div>
        </div>
        )}
      </div>
    </div>
  )
}
