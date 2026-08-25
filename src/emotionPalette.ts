// 플루치크 8대분류 기반 감정 팔레트. api/chat.ts의 EMOTION_PALETTE와 같은 단어 구성을
// 프론트에서도 그대로 써서, AI가 골라주는 감정 단어와 진주 창고의 분류가 서로 어긋나지 않게 함.
export type EmotionCategory = '기쁨' | '신뢰' | '두려움' | '놀람' | '슬픔' | '혐오' | '분노' | '기대' | '기타'

export const EMOTION_CATEGORIES: Exclude<EmotionCategory, '기타'>[] = [
  '기쁨',
  '신뢰',
  '두려움',
  '놀람',
  '슬픔',
  '혐오',
  '분노',
  '기대',
]

export const CATEGORY_META: Record<EmotionCategory, { color: string; glow: string }> = {
  기쁨: { color: '#f3c94d', glow: 'rgba(243, 201, 77, 0.55)' },
  신뢰: { color: '#34d399', glow: 'rgba(52, 211, 153, 0.5)' },
  두려움: { color: '#9b7fd4', glow: 'rgba(155, 127, 212, 0.5)' },
  놀람: { color: '#f2994a', glow: 'rgba(242, 153, 74, 0.5)' },
  슬픔: { color: '#3b7dd8', glow: 'rgba(59, 125, 216, 0.5)' },
  혐오: { color: '#8a9a3f', glow: 'rgba(138, 154, 63, 0.5)' },
  분노: { color: '#e0684f', glow: 'rgba(224, 104, 79, 0.5)' },
  기대: { color: '#5fd0ea', glow: 'rgba(95, 208, 234, 0.5)' },
  기타: { color: '#9aa7b0', glow: 'rgba(154, 167, 176, 0.4)' },
}

const PALETTE: Record<Exclude<EmotionCategory, '기타'>, string[]> = {
  기쁨: [
    '뿌듯하다', '벅차다', '보람차다', '대견하다', '자랑스럽다',
    '후련하다', '홀가분하다', '개운하다', '가뿐하다',
    '안심되다', '다행이다', '마음이 놓이다',
    '만족스럽다', '흐뭇하다', '행복하다',
    '즐겁다', '신나다', '유쾌하다', '흥겹다',
    '설레다', '들뜨다', '기대되다',
    '감동하다', '뭉클하다', '울컥하다',
    '좋아하다', '사랑스럽다', '소중하다',
  ],
  신뢰: [
    '편안하다', '아늑하다', '포근하다',
    '평온하다', '고요하다', '잔잔하다',
    '따뜻하다', '다정하다', '정겹다',
    '넉넉하다', '너그럽다', '여유롭다',
    '친하다', '돈독하다', '정이 들다',
    '든든하다', '힘이 나다',
    '고맙다', '감사하다', '위로받다',
  ],
  두려움: [
    '막막하다', '부담스럽다', '버겁다',
    '긴장되다', '초조하다', '조마조마하다',
    '불안하다', '걱정되다', '심란하다',
    '두렵다', '겁나다', '떨리다',
    '애매하다', '망설여지다', '갈팡질팡하다',
  ],
  놀람: [
    '당황스럽다', '멍해지다', '말문이 막히다',
    '충격받다', '놀라다', '혼란스럽다', '경악하다',
    '어리둥절하다', '얼떨떨하다', '황당하다',
    '뜨끔하다', '심장이 철렁하다',
  ],
  슬픔: [
    '서운하다', '섭섭하다', '아쉽다',
    '속상하다', '서럽다', '눈물이 나다',
    '허탈하다', '지치다', '무기력하다', '의욕이 없다',
    '울적하다', '우울하다', '공허하다', '허전하다',
    '쓸쓸하다', '그립다', '보고 싶다',
    '후회하다', '자책하다', '좌절하다',
    '가슴이 아프다', '속이 쓰리다',
  ],
  혐오: [
    '지루하다', '따분하다', '권태롭다',
    '못마땅하다', '언짢다', '불만스럽다',
    '귀찮다', '성가시다',
    '꺼림칙하다', '찜찜하다',
    '불쾌하다', '역겹다', '정 떨어지다',
    '부끄럽다', '민망하다', '창피하다', '쑥스럽다',
    '불편하다', '거북하다', '서먹하다',
  ],
  분노: [
    '억울하다', '분하다', '원망스럽다',
    '짜증나다', '신경질나다', '거슬리다',
    '답답하다', '갑갑하다', '속터지다',
    '화나다', '열받다', '발끈하다',
    '울화통 터지다', '참담하다', '한맺히다',
  ],
  기대: [
    '기대되다', '설레다', '궁금하다',
    '조급하다', '안달나다',
    '몰입하다', '집중하다', '빠지다',
    '도전하다', '자신감이 붙다', '꾸준하다',
  ],
}

const WORD_TO_CATEGORY = new Map<string, Exclude<EmotionCategory, '기타'>>()
for (const category of EMOTION_CATEGORIES) {
  for (const word of PALETTE[category]) {
    if (!WORD_TO_CATEGORY.has(word)) WORD_TO_CATEGORY.set(word, category)
  }
}

function normalize(word: string): string {
  return word.trim().replace(/[^가-힣a-zA-Z]/g, '')
}

// 어미 몇 개만 대충 벗겨서 어근 비교용으로 씀 — 완벽한 형태소 분석이 아니라, 사용자가
// "서운함"처럼 팔레트와 다른 활용형을 직접 입력해도 웬만하면 같은 카테고리로 묶기 위한 근사치.
const ENDING_RE = /(스럽다|롭다|되다|하다|나다|지다|다)$/

function stem(word: string): string {
  return normalize(word).replace(ENDING_RE, '')
}

export function categorizeEmotion(rawWord: string): EmotionCategory {
  const target = normalize(rawWord)
  if (!target) return '기타'

  const exact = WORD_TO_CATEGORY.get(target)
  if (exact) return exact

  const targetStem = stem(target)
  if (targetStem) {
    for (const [word, category] of WORD_TO_CATEGORY) {
      const wordStem = stem(word)
      if (wordStem && (targetStem.includes(wordStem) || wordStem.includes(targetStem))) {
        return category
      }
    }
  }

  if (target.length >= 2) {
    const prefix = target.slice(0, 2)
    for (const [word, category] of WORD_TO_CATEGORY) {
      if (word.startsWith(prefix)) return category
    }
  }

  return '기타'
}
