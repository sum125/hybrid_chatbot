import { OtterStage } from '../components/OtterStage'

export default function Welcome({
  onStart,
  onFloat,
  onArchive,
  onSquish,
  onLogout,
}: {
  onStart: () => void
  onFloat: () => void
  onArchive: () => void
  onSquish: () => void
  onLogout: () => void
}) {
  function handleLogoutClick() {
    const confirmed = window.confirm('로그아웃할까요? 기록은 그대로 남아 있고, 같은 닉네임으로 다시 들어오면 이어서 볼 수 있어요.')
    if (confirmed) onLogout()
  }

  return (
    <div className="welcome-page">
      <div className="droplet-field" aria-hidden="true">
        <span className="droplet d1" />
        <span className="droplet d2" />
        <span className="droplet d3" />
        <span className="droplet d4" />
        <span className="droplet d5" />
        <span className="droplet d6" />
      </div>

      <header className="welcome-nav">
        <span className="welcome-nav-brand">결</span>
        <button type="button" className="welcome-nav-logout" onClick={handleLogoutClick}>
          로그아웃
        </button>
      </header>

      <div className="welcome-hero">
        <div className="welcome-copy">
          <p className="welcome-eyebrow">내 감정을 더 명확하게!</p>
          <h1 className="welcome-title">어서 오세요</h1>
          <p className="welcome-sub">
            오늘 있었던 일, 여기 잠깐 내려놓고 가요.
            <br />
            해달과 함께 감정을 정리하며, 내 감정에 더 가까워져볼게요.
          </p>
          <button type="button" className="welcome-start" onClick={onStart}>
            시작할게요
          </button>
          <button type="button" className="welcome-float-link" onClick={onArchive}>
            쌓아온 기록 보기
          </button>
        </div>

        <div className="welcome-stage-col">
          <div className="welcome-stage-frame">
            <span className="stage-bubble sb1" aria-hidden="true" />
            <span className="stage-bubble sb2" aria-hidden="true" />
            <span className="stage-bubble sb3" aria-hidden="true" />
            <span className="stage-bubble sb4" aria-hidden="true" />
            <OtterStage className="welcome-stage" />
          </div>
          <button type="button" className="welcome-float-link" onClick={onFloat}>
            같이 둥둥 떠다니기
          </button>
          <button type="button" className="welcome-float-link" onClick={onSquish}>
            말랑말랑 놀아주기
          </button>
          <p className="welcome-hint">드래그하면 캐릭터를 돌려볼 수 있어요</p>
        </div>
      </div>
    </div>
  )
}