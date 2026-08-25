import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { Bubble, TypingBubble } from '../components/Bubble'
import { EmotionChips } from '../components/EmotionChips'
import { InputBar } from '../components/InputBar'
import { ClosingSummary } from '../components/ClosingSummary'
import { SafetyCard } from '../components/SafetyCard'
import { SelfDefine } from '../components/SelfDefine'
import type { OtterMood } from '../components/OtterMascot'
import type { AssistantTurn, ChatMessage, SummaryPayload } from '../types'
import { appendToArchive } from '../archive'
import { categorizeEmotion } from '../emotionPalette'
import { trackEvent } from '../analytics'

// three.js is a meaningful chunk of weight — load it only once the chat
// screen actually mounts, not as part of the app's very first paint.
const OtterMascot = lazy(() => import('../components/OtterMascot').then((m) => ({ default: m.OtterMascot })))
const OtterPeek = lazy(() => import('../components/OtterPeek').then((m) => ({ default: m.OtterPeek })))

const IDLE_PEEK_MS = 20000

const ENTRY_OPTIONS = ['막막해요', '화나요', '슬퍼요', '좋아요', '뿌듯해요', '그냥 그래요']
// option_type이 'detail'일 때 쓰는 이어쓰기 문구는 LLM한테 맡기지 않고 고정값으로 처리.
// 매번 문구가 들쭉날쭉하거나(가끔 비어서 오기도 함) 이상한 톤으로 나오는 걸 막기 위함 —
// 클릭하면 InputBar에 그대로 채워져서(setDraft) 사용자가 이어서 타이핑하는 구조라
// 특정 맥락에 안 맞아도 크게 어색하지 않고, 항상 안정적으로 뜸.
const DETAIL_STARTERS = ['왜 그러냐면', '어떤 상황에서 그랬냐면', '뭐가 그렇게 생각하게 만들었냐면']
const ENTRY_GREETING = '오늘 하루는 어땠어?'
// Picking one of these signals real distress, worth a brief empathy pose.
// "그냥 그래요" is deliberately excluded — it's a neutral/flat answer.
const EMPATHY_TRIGGER_LABELS = new Set(['막막해요', '화나요', '슬퍼요'])
const EMPATHY_POSE_DURATION_MS = 2600

// --- session persistence (this device / browser only, not cross-device) ---
// Namespaced by the logged-in user's id so switching who's logged in on this
// device never mixes one person's chat into another's. Just the in-progress
// draft — completed records live in Supabase and sync across devices.
const sessionKey = (userId: string) => `gyeol.session.${userId}`

// 'defining' is a purely client-side step — the API never returns it. The
// server only ever says 'dialogue' | 'closing' | 'safety'; when it says
// 'closing' we detour through 'defining' before actually showing the
// summary, so the user gets to name their own emotion first.
type UiStage = 'dialogue' | 'defining' | 'closing' | 'safety'

interface StoredSession {
  history: ChatMessage[]
  currentOptions: string[] | null
  optionType: 'emotion' | 'detail'
  stage: UiStage
  pendingSummary: SummaryPayload | null
  summary: SummaryPayload | null
  safetyMessage: string
}

function loadStoredSession(userId: string): StoredSession | null {
  try {
    const raw = localStorage.getItem(sessionKey(userId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as StoredSession
    if (!Array.isArray(parsed.history) || parsed.history.length === 0) return null

    // 아직 인사말에만 머물러 있는(아무 것도 선택 안 한) 첫 진입 상태라면, 캐싱된 예전
    // 옵션 문구 대신 코드에 있는 최신 ENTRY_OPTIONS로 덮어써서 문구를 바꿨을 때 바로 반영되게 함.
    if (parsed.history.length === 1 && parsed.stage === 'dialogue') {
      return { ...parsed, currentOptions: ENTRY_OPTIONS, optionType: 'emotion' }
    }
    return parsed
  } catch {
    return null
  }
}

function clearStoredSession(userId: string) {
  try {
    localStorage.removeItem(sessionKey(userId))
  } catch {
    // ignore
  }
}

const defaultSession: StoredSession = {
  history: [{ role: 'ai', content: ENTRY_GREETING }],
  currentOptions: ENTRY_OPTIONS,
  optionType: 'emotion',
  stage: 'dialogue',
  pendingSummary: null,
  summary: null,
  safetyMessage: '',
}

export default function ChatScreen({ onGoHome, userId }: { onGoHome: () => void; userId: string }) {
  const initialSession = useRef(loadStoredSession(userId) ?? defaultSession).current
  // Reference equality works here because defaultSession is a single stable
  // module-level object — loadStoredSession() only ever returns a *new*
  // parsed object or null, never that exact reference.
  const isReturningSession = useRef(initialSession !== defaultSession).current

  const [history, setHistory] = useState<ChatMessage[]>(initialSession.history)
  const [currentOptions, setCurrentOptions] = useState<string[] | null>(initialSession.currentOptions)
  const [optionType, setOptionType] = useState<'emotion' | 'detail'>(initialSession.optionType)
  const [stage, setStage] = useState<UiStage>(initialSession.stage)
  const [pendingSummary, setPendingSummary] = useState<SummaryPayload | null>(initialSession.pendingSummary)
  const [summary, setSummary] = useState<SummaryPayload | null>(initialSession.summary)
  const [safetyMessage, setSafetyMessage] = useState(initialSession.safetyMessage)
  const [isThinking, setIsThinking] = useState(false)
  const [empathyPulse, setEmpathyPulse] = useState(false)
  const [draft, setDraft] = useState('')
  const [peekTrigger, setPeekTrigger] = useState<'return' | 'idle' | null>(isReturningSession ? 'return' : null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const empathyTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [history, isThinking, summary, safetyMessage, pendingSummary])

  useEffect(() => {
    return () => {
      if (empathyTimeoutRef.current) clearTimeout(empathyTimeoutRef.current)
    }
  }, [])

  // 대화 중도포기 감지: 화면을 떠날 때(뒤로가기 등으로 이 컴포넌트가 unmount될 때) 아직
  // 감정 정의(closing)까지 못 갔고 실제로 몇 마디라도 나눴다면 이탈로 기록.
  // 매 렌더마다 최신 값을 ref에 담아두고, unmount 시점에만 그 ref를 읽어서 판단함.
  const stageRef = useRef(stage)
  const historyRef = useRef(history)
  useEffect(() => {
    stageRef.current = stage
    historyRef.current = history
  }, [stage, history])

  useEffect(() => {
    return () => {
      if (stageRef.current !== 'closing' && historyRef.current.length > 1) {
        trackEvent('chat_abandoned', 'chat', {
          stage: stageRef.current,
          turnCount: historyRef.current.length,
        })
      }
    }
  }, [])

  // Idle nudge: if the user sits on the dialogue stage without typing or
  // getting a new message for a while, let the peeking otter surface once
  // as a gentle "still here, no rush" presence — never while another peek
  // (e.g. the return greeting) is already showing, and it stands down the
  // moment the user does anything.
  useEffect(() => {
    if (stage !== 'dialogue' || isThinking) return
    const timer = setTimeout(() => {
      setPeekTrigger((current) => current ?? 'idle')
    }, IDLE_PEEK_MS)
    return () => clearTimeout(timer)
  }, [draft, history, stage, isThinking])

  useEffect(() => {
    try {
      localStorage.setItem(
        sessionKey(userId),
        JSON.stringify({
          history,
          currentOptions,
          optionType,
          stage,
          pendingSummary,
          summary,
          safetyMessage,
        } satisfies StoredSession)
      )
    } catch {
      // storage full or unavailable (e.g. private browsing) — fail silently
    }
  }, [history, currentOptions, optionType, stage, pendingSummary, summary, safetyMessage, userId])

  function pulseEmpathy() {
    setEmpathyPulse(true)
    if (empathyTimeoutRef.current) clearTimeout(empathyTimeoutRef.current)
    empathyTimeoutRef.current = setTimeout(() => setEmpathyPulse(false), EMPATHY_POSE_DURATION_MS)
  }

  async function submitHistory(nextHistory: ChatMessage[]) {
    setHistory(nextHistory)
    setCurrentOptions(null)
    setDraft('')
    setIsThinking(true)

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({
            role: m.role === 'ai' ? 'assistant' : 'user',
            content: m.content,
          })),
        }),
      })

      const data: AssistantTurn & { error?: string; detail?: string } = await res.json()
      setIsThinking(false)

      if (!res.ok || !data.message) {
        console.error('chat api error', data.error, data.detail)
        setHistory((h) => [
          ...h,
          { role: 'ai', content: '지금 응답을 받는 데 문제가 있었어요. 다시 한 번 이야기해줄 수 있을까?' },
        ])
        return
      }

      if (data.stage === 'safety') {
        setSafetyMessage(data.message)
        setStage('safety')
        return
      }

      setHistory((h) => [...h, { role: 'ai', content: data.message }])

      if (data.stage === 'closing' && data.summary) {
        // Detour through the self-definition step instead of jumping
        // straight to the summary card.
        setPendingSummary(data.summary)
        setStage('defining')
      } else {
        const nextOptionType = data.option_type ?? 'emotion'
        setCurrentOptions(nextOptionType === 'detail' ? DETAIL_STARTERS : data.emotion_options ?? null)
        setOptionType(nextOptionType)
      }
    } catch (err) {
      setIsThinking(false)
      setHistory((h) => [
        ...h,
        { role: 'ai', content: '지금 연결이 잠깐 끊겼어요. 다시 한 번 이야기해줄 수 있을까?' },
      ])
    }
  }

  async function sendTurn(userText: string) {
    if (EMPATHY_TRIGGER_LABELS.has(userText)) {
      pulseEmpathy()
    }
    await submitHistory([...history, { role: 'user', content: userText }])
  }

  async function editAndResend(index: number, newText: string) {
    if (EMPATHY_TRIGGER_LABELS.has(newText)) {
      pulseEmpathy()
    }
    setPendingSummary(null)
    setSummary(null)
    setSafetyMessage('')
    setStage('dialogue')
    const truncated = history.slice(0, index)
    await submitHistory([...truncated, { role: 'user', content: newText }])
  }

  function handleConfirmDefinition(userDefinedEmotion: string) {
    if (!pendingSummary) return
    const finalSummary = { ...pendingSummary, userDefinedEmotion }
    setSummary(finalSummary)
    setPendingSummary(null)
    setStage('closing')
    trackEvent('chat_completed', 'chat', { turnCount: history.length })
    // UI는 바로 다음 화면(closing)으로 넘어가고, DB 저장은 백그라운드로 흘려보냄
    appendToArchive({
      date: new Date().toISOString(),
      userDefinedEmotion,
      cause: finalSummary.cause,
      oneLine: finalSummary.one_line,
      category: categorizeEmotion(userDefinedEmotion),
    }).catch((err) => console.error('Failed to save archive record', err))
  }

  function handleContinueDialogue() {
    setPendingSummary(null)
    setStage('dialogue')
  }

  function handleRestart() {
    clearStoredSession(userId)
    setHistory([{ role: 'ai', content: ENTRY_GREETING }])
    setCurrentOptions(ENTRY_OPTIONS)
    setOptionType('emotion')
    setStage('dialogue')
    setPendingSummary(null)
    setSummary(null)
    setSafetyMessage('')
    setEmpathyPulse(false)
    setDraft('')
  }

  const mood: OtterMood =
    stage === 'safety' ? 'calm'
    : stage === 'closing' || stage === 'defining' ? 'healing'
    : empathyPulse ? 'empathy'
    : isThinking ? 'listening'
    : 'idle'

  return (
    <div className="chat-page">
      <div className="droplet-field" aria-hidden="true">
        <span className="droplet d1" />
        <span className="droplet d2" />
        <span className="droplet d3" />
      </div>
      <div className="app-shell">
        <header className="app-header">
          <button type="button" className="home-btn" onClick={onGoHome} aria-label="홈으로">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <path
                d="M4 11.5L12 4L20 11.5M6 9.5V20H18V9.5"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>

          <div className="brand">
            <Suspense fallback={<div className="brand-avatar" />}>
              <OtterMascot mood={mood} className="brand-avatar" />
            </Suspense>
            <div className="brand-text">
              <span className="brand-mark">결</span>
              <span className="brand-sub">오늘의 마음을 남겨두는 곳</span>
            </div>
          </div>
          <div className="presence-dot" aria-hidden="true" />
        </header>

        <div className="disclosure">
          <strong>결</strong>은 상담이 아니에요. 이전에 한 말을 기억하며 되묻는, 스스로 정리하는 기록 도구예요.
          위급한 상황이라면 아래 전문 자원으로 연결해줄게요.
        </div>

        <div className="conversation" ref={scrollRef}>
          {history.map((m, i) => (
            <Bubble
              role={m.role}
              key={i}
              editable={m.role === 'user' && !isThinking}
              onEditConfirm={(newText) => editAndResend(i, newText)}
            >
              {m.content}
            </Bubble>
          ))}
          {isThinking && <TypingBubble />}
          {stage === 'defining' && pendingSummary && (
            <SelfDefine summary={pendingSummary} onConfirm={handleConfirmDefinition} onContinue={handleContinueDialogue} />
          )}
          {stage === 'closing' && summary && <ClosingSummary summary={summary} onRestart={handleRestart} />}
          {stage === 'safety' && <SafetyCard message={safetyMessage} onRestart={handleRestart} />}
        </div>

        {currentOptions && stage === 'dialogue' && !isThinking && (
          <EmotionChips
            options={currentOptions}
            type={optionType}
            onPick={(label) => {
              setCurrentOptions(null)
              if (optionType === 'detail') {
                setDraft(label)
              } else {
                sendTurn(label)
              }
            }}
            onSkip={() => setCurrentOptions(null)}
          />
        )}

        {stage === 'dialogue' && (
          <InputBar
            value={draft}
            onChange={setDraft}
            disabled={isThinking}
            onSend={sendTurn}
            onPause={handleRestart}
            slotAbovePause={
              history.length > 2 && !isThinking ? (
                <button
                  type="button"
                  className="wrap-up-link"
                  onClick={() => sendTurn('오늘은 여기까지 정리하고 싶어')}
                >
                  오늘은 여기까지 정리할래요
                </button>
              ) : null
            }
          />
        )}

        {peekTrigger && (
          <div className="otter-peek-corner">
            <Suspense fallback={null}>
              <OtterPeek onDone={() => setPeekTrigger(null)} />
            </Suspense>
          </div>
        )}
      </div>
    </div>
  )
}