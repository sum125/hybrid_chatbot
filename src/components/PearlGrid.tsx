import { useState } from 'react'
import type { ArchiveRecord } from '../archive'
import { groupByCategory } from '../archive'
import { CATEGORY_META, EMOTION_CATEGORIES, type EmotionCategory } from '../emotionPalette'

function tierClass(count: number): string {
  if (count === 0) return 'pearl-dead'
  if (count <= 2) return 'pearl-tier-1'
  if (count <= 5) return 'pearl-tier-2'
  return 'pearl-tier-3'
}

function Pearl({
  category,
  count,
  shaking,
  onTap,
  extraClassName,
}: {
  category: EmotionCategory
  count: number
  shaking: boolean
  onTap: () => void
  extraClassName?: string
}) {
  const meta = CATEGORY_META[category]
  return (
    <button
      type="button"
      className={`pearl ${tierClass(count)}${shaking ? ' pearl-shake' : ''}${extraClassName ? ` ${extraClassName}` : ''}`}
      style={{ '--pearl-color': meta.color, '--pearl-glow': meta.glow } as React.CSSProperties}
      onClick={onTap}
      aria-label={`${category} ${count}개`}
    >
      <span className="pearl-orb" aria-hidden="true" />
      <span className="pearl-label">{category}</span>
      <span className="pearl-count">{count}</span>
    </button>
  )
}

export function PearlGrid({
  records,
  onSelectCategory,
}: {
  records: ArchiveRecord[]
  onSelectCategory: (category: EmotionCategory) => void
}) {
  const groups = groupByCategory(records)
  const [shaking, setShaking] = useState<EmotionCategory | null>(null)

  function handleTap(category: EmotionCategory, count: number) {
    if (count === 0) {
      setShaking(category)
      window.setTimeout(() => setShaking((current) => (current === category ? null : current)), 200)
      return
    }
    onSelectCategory(category)
  }

  const otherCount = groups['기타']?.length ?? 0

  return (
    <div className="pearl-grid-wrap">
      <div className="pearl-grid">
        {EMOTION_CATEGORIES.map((category) => {
          const count = groups[category]?.length ?? 0
          return (
            <Pearl
              key={category}
              category={category}
              count={count}
              shaking={shaking === category}
              onTap={() => handleTap(category, count)}
            />
          )
        })}
      </div>

      <Pearl
        category="기타"
        count={otherCount}
        shaking={shaking === '기타'}
        onTap={() => handleTap('기타', otherCount)}
        extraClassName="pearl-other"
      />
    </div>
  )
}
