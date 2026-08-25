import { lazy, Suspense, useEffect, useState } from 'react'
import { groupByCategory, loadArchive, type ArchiveRecord } from '../archive'
import { PearlGrid } from '../components/PearlGrid'
import { loadShellModel } from '../otter/loadShellModel'
import type { EmotionCategory } from '../emotionPalette'

const OtterStage = lazy(() => import('../components/OtterStage').then((m) => ({ default: m.OtterStage })))

const POLISH_TARGET_COUNT = 7

// 진주 창고는 조개 히어로 아래 영역을 갈아끼우는 3단계 상태로 구현.
// 'list': 기존 전체 기록(변화 없음) / 'grid': 8+1 진주 그리드 / 'cards': 고른 카테고리만 필터링된 카드
type ArchiveView = 'list' | 'grid' | 'cards'

function formatDate(iso: string) {
  const d = new Date(iso)
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`
}

export default function Archive({ onBack, onStartChat }: { onBack: () => void; onStartChat: () => void }) {
  const [records, setRecords] = useState<ArchiveRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [view, setView] = useState<ArchiveView>('list')
  const [activeCategory, setActiveCategory] = useState<EmotionCategory | null>(null)

  useEffect(() => {
    let cancelled = false
    loadArchive().then((loaded) => {
      if (cancelled) return
      setRecords([...loaded].reverse()) // newest first
      setLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const count = records.length
  const progress = Math.min(1, count / POLISH_TARGET_COUNT)

  const grouped = groupByCategory(records)
  const activeRecords = activeCategory ? grouped[activeCategory] ?? [] : []

  return (
    <div className="archive-page">
      <div className="droplet-field" aria-hidden="true">
        <span className="droplet d1" />
        <span className="droplet d2" />
        <span className="droplet d3" />
      </div>

      <button type="button" className="home-btn archive-back" onClick={onBack} aria-label="돌아가기">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
          <path d="M15 5L8 12L15 19" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      <div className="archive-hero">
        <div className="welcome-stage-frame archive-stage-frame">
          <Suspense fallback={null}>
            <OtterStage
              className="welcome-stage"
              modelLoader={loadShellModel}
              polishTargets="all"
              ariaLabel="쌓아온 기록을 품은 조개 3D 미리보기"
              autoRotate={false}
              viewDirection={[1, 5, 1]}
            />
          </Suspense>
        </div>

        <p className="archive-eyebrow">쌓아온 기록</p>
        <h1 className="archive-title">
          {loading ? '조개를 불러오는 중…' : count === 0 ? '아직 조개가 조금 거칠어요' : `${count}번의 기록을 함께했어요`}
        </h1>
        <p className="archive-sub">
          {loading
            ? ''
            : count === 0
            ? '기록이 쌓일 때마다, 품고 있는 조개가 조금씩 매끄러워져요.'
            : progress >= 1
              ? '조개가 이제 뽀득뽀득 윤이 나요.'
              : '기록이 쌓일수록 조개가 조금씩 더 매끄러워지고 있어요.'}
        </p>

        <div className="archive-progress-track" aria-hidden="true">
          <div className="archive-progress-fill" style={{ width: `${progress * 100}%` }} />
        </div>
        <p className="archive-progress-label">{count} / {POLISH_TARGET_COUNT}</p>
        <button type="button" className="welcome-start archive-chat-btn" onClick={onStartChat}>
          대화하러 가기
        </button>
      </div>

      {view === 'list' && (
        <>
          <button type="button" className="welcome-float-link pearl-entry-btn" onClick={() => setView('grid')}>
            진주 창고 보기 ▾
          </button>

          <div className="archive-list">
            {!loading && records.length === 0 && (
              <p className="archive-empty">아직 기록이 없어요. 첫 대화를 마치면 여기에 남아요.</p>
            )}
            {records.map((r, i) => (
              <div className="archive-card" key={i}>
                <div className="archive-card-top">
                  <span className="archive-card-date">{formatDate(r.date)}</span>
                  <span className="summary-emotion-tag summary-emotion-tag--mine">{r.userDefinedEmotion}</span>
                </div>
                <p className="archive-card-cause">{r.cause}</p>
                <p className="archive-card-oneline">{r.oneLine}</p>
              </div>
            ))}
          </div>
        </>
      )}

      {view === 'grid' && (
        <div className="pearl-stage">
          <button type="button" className="pearl-back-link" onClick={() => setView('list')}>
            ← 기록으로 돌아가기
          </button>

          <PearlGrid
            records={records}
            onSelectCategory={(category) => {
              setActiveCategory(category)
              setView('cards')
            }}
          />

          {count === 0 && (
            <p className="pearl-empty-hint">아직 아무 감정도 발견하지 못했어요, 오늘 하나 찾아볼까요?</p>
          )}
        </div>
      )}

      {view === 'cards' && activeCategory && (
        <div className="pearl-card-stage">
          <button type="button" className="pearl-back-link" onClick={() => setView('grid')}>
            ← 창고로 돌아가기
          </button>

          <h2 className="pearl-card-heading">
            {activeCategory} — {activeRecords.length}번 느꼈어요
          </h2>

          <div className="archive-list">
            {activeRecords.map((r, i) => (
              <div className="archive-card" key={i}>
                <div className="archive-card-top">
                  <span className="archive-card-date">{formatDate(r.date)}</span>
                  <span className="summary-emotion-tag summary-emotion-tag--mine">{r.userDefinedEmotion}</span>
                </div>
                <p className="archive-card-cause">{r.cause}</p>
                <p className="archive-card-oneline">{r.oneLine}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
