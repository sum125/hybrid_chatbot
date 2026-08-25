import { Suspense, lazy, useEffect, useState } from 'react'
import { RaftLoading } from './components/RaftLoading'
import ChatScreen from './screens/ChatScreen'
import { logout, onAuthChange, getSessionUserId } from './profile'
import { trackEvent } from './analytics'
import './styles.css'

const Welcome = lazy(() => import('./screens/Welcome'))
const FloatTogether = lazy(() => import('./screens/FloatTogether'))
const Archive = lazy(() => import('./screens/Archive'))
const Onboarding = lazy(() => import('./screens/Onboarding'))
const SquishyOtter = lazy(() => import('./screens/SquishyOtter'))
const ResetPassword = lazy(() => import('./screens/ResetPassword'))

type Screen = 'onboarding' | 'welcome' | 'chat' | 'float' | 'archive' | 'squish'

export default function App() {
  // undefined = 세션 확인 중, null = 로그아웃 상태, string = 로그인된 유저 id
  const [userId, setUserId] = useState<string | null | undefined>(undefined)
  const [screen, setScreen] = useState<Screen>('onboarding')
  // 비밀번호 재설정 메일의 링크를 타고 막 돌아온 상태 — 다른 모든 화면보다 우선해서 보여줌
  const [passwordRecovery, setPasswordRecovery] = useState(false)

  useEffect(() => {
    getSessionUserId().then((id) => {
      setUserId(id)
      setScreen(id ? 'welcome' : 'onboarding')
    })
    return onAuthChange((id, event) => {
      setUserId(id)
      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecovery(true)
        return
      }
      if (!id) setScreen('onboarding')
    })
  }, [])

  function handleLogout() {
    logout()
    setScreen('onboarding')
  }

  // 세션 확인이 끝난 뒤부터, 화면이 바뀔 때마다 방문 이벤트 기록 (로그인 전 이탈도 보고 싶어서
  // 세션 확인 자체는 기다리지만 로그인 여부는 안 따짐)
  useEffect(() => {
    if (userId === undefined) return
    trackEvent('screen_view', screen)
  }, [screen, userId])

  if (passwordRecovery) {
    return (
      <Suspense fallback={<RaftLoading />}>
        <ResetPassword
          onDone={() => {
            setPasswordRecovery(false)
            setScreen('welcome')
          }}
        />
      </Suspense>
    )
  }

  if (userId === undefined) {
    return <RaftLoading />
  }

  if (screen === 'onboarding') {
    return (
      <Suspense fallback={<RaftLoading />}>
        <Onboarding
          onDone={(id) => {
            setUserId(id)
            setScreen('welcome')
          }}
        />
      </Suspense>
    )
  }

  if (screen === 'welcome') {
    return (
      <Suspense fallback={<RaftLoading />}>
        <Welcome
          onStart={() => setScreen('chat')}
          onFloat={() => setScreen('float')}
          onArchive={() => setScreen('archive')}
          onSquish={() => setScreen('squish')}
          onLogout={handleLogout}
        />
      </Suspense>
    )
  }

  if (screen === 'float') {
    return (
      <Suspense fallback={<RaftLoading />}>
        <FloatTogether onBack={() => setScreen('welcome')} />
      </Suspense>
    )
  }

  if (screen === 'squish') {
    return (
      <Suspense fallback={<RaftLoading />}>
        <SquishyOtter onBack={() => setScreen('welcome')} />
      </Suspense>
    )
  }

  if (screen === 'archive') {
    return (
      <Suspense fallback={<RaftLoading />}>
        <Archive onBack={() => setScreen('welcome')} onStartChat={() => setScreen('chat')} />
      </Suspense>
    )
  }

  return <ChatScreen onGoHome={() => setScreen('welcome')} userId={userId ?? 'guest'} />
}
