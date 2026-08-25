import type { VercelRequest, VercelResponse } from '@vercel/node'

// ---------------------------------------------------------------------------
// Deterministic safety layer — unchanged. Runs BEFORE the model is ever
// called, regardless of which AI provider is behind it.
// ---------------------------------------------------------------------------
const CRISIS_PATTERNS: RegExp[] = [
  /죽고\s*싶/, /자살/, /자해/, /사라지고\s*싶/, /더\s*이상\s*살고\s*싶지/,
  /끝내고\s*싶/, /living\s*doesn'?t/i, /suicid/i, /self[-\s]?harm/i, /kill myself/i,
]

function hitsCrisisPattern(text: string): boolean {
  return CRISIS_PATTERNS.some((re) => re.test(text))
}

const SAFETY_MESSAGE =
  '지금 많이 힘든 상태일 수 있겠다는 생각이 들어요. 이 대화는 그 무게를 다루도록 만들어지지 않았어요. ' +
  '지금 이 순간, 아래 연락처로 이야기해볼 수 있어요. 당신은 혼자가 아니에요.'

// ---------------------------------------------------------------------------
// Structured output contract, OpenAI function-calling style. Same fields as
// before — the frontend never needs to know which provider is behind this.
// ---------------------------------------------------------------------------
const RESPOND_FUNCTION = {
  name: 'respond',
  description: 'Send a structured turn back to the check-in interface.',
  parameters: {
    type: 'object',
    properties: {
      stage: {
        type: 'string',
        enum: ['dialogue', 'closing'],
        description:
          "'dialogue' to continue the conversation, 'closing' only when the user's emotion has been named and acknowledged and they show signs of natural completion (e.g. 'that's enough', a settled short reply, or the exchange has run 4-6 turns without new material).",
      },
      message: {
        type: 'string',
        description:
          'The next thing to say to the user, in Korean, plain and warm, one short paragraph at most. Never phrased as advice, a diagnosis, or a solution. Always written as if you remember everything said earlier in this conversation.',
      },
      option_type: {
        type: 'string',
        enum: ['emotion', 'detail'],
        description:
          "Decide which kind of chips the user needs right now, based on their MOST RECENT message. Use 'emotion' when that message already carries enough feeling to plausibly name it. Use 'detail' when that message is still mostly describing an event, fact, or situation with little emotional language yet. Omit when stage is 'closing'.",
      },
      emotion_options: {
        type: 'array',
        items: { type: 'string' },
        description:
          "When option_type is 'emotion': 2-4 short Korean emotion words directly grounded in the user's MOST RECENT message. When option_type is 'detail': 2-4 short Korean writing-starter phrases that help the user keep describing what happened, e.g. '그게 왜 그렇게 됐냐면'. Omit when stage is 'closing'.",
      },
      summary: {
        type: 'object',
        properties: {
          emotions: { type: 'array', items: { type: 'string' } },
          cause: { type: 'string' },
          one_line: { type: 'string' },
          candidate_emotions: {
            type: 'array',
            items: { type: 'string' },
            description:
              '4-6 nuanced Korean emotion words drawn from the WHOLE conversation — richer and more varied than `emotions`, for the user to pick from when self-defining their emotion.',
          },
        },
        required: ['emotions', 'cause', 'one_line', 'candidate_emotions'],
        description: "Required when stage is 'closing'.",
      },
    },
    required: ['stage', 'message'],
  },
}

// 감정 팔레트 — 플루치크 8대분류 × 결 세분화. 박인조·민경환(2005)의 검증된
// 한국어 감정단어 434개 목록 기준으로 저친숙도 단어를 뺀 구성.
const EMOTION_PALETTE = `
[기쁨] 성취/뿌듯함: 뿌듯하다,벅차다,보람차다,대견하다,자랑스럽다 · 후련함/가벼움: 후련하다,홀가분하다,개운하다,가뿐하다 · 안도: 안심되다,다행이다,마음이 놓이다 · 충만/만족: 만족스럽다,흐뭇하다,행복하다 · 유쾌함: 즐겁다,신나다,유쾌하다,흥겹다 · 설렘: 설레다,들뜨다,기대되다 · 감동: 감동하다,뭉클하다,울컥하다 · 애정: 좋아하다,사랑스럽다,소중하다
[신뢰] 편안함: 편안하다,아늑하다,포근하다 · 평온함: 평온하다,고요하다,잔잔하다 · 다정함: 따뜻하다,다정하다,정겹다 · 너그러움: 넉넉하다,너그럽다,여유롭다 · 친밀함: 친하다,돈독하다,정이 들다 · 든든함: 든든하다,힘이 나다 · 고마움: 고맙다,감사하다,위로받다
[두려움] 막막함: 막막하다,부담스럽다,버겁다 · 긴장/초조: 긴장되다,초조하다,조마조마하다 · 불안: 불안하다,걱정되다,심란하다 · 두려움/겁: 두렵다,겁나다,떨리다 · 모호함/못정함: 애매하다,망설여지다,갈팡질팡하다
[놀람] 당황: 당황스럽다,멍해지다,말문이 막히다 · 충격: 충격받다,놀라다,혼란스럽다,경악하다(아주 강할 때) · 어리둥절함: 어리둥절하다,얼떨떨하다,황당하다 · 뜨끔함: 뜨끔하다,심장이 철렁하다
[슬픔] 서운함: 서운하다,섭섭하다,아쉽다 · 속상함/서러움: 속상하다,서럽다,눈물이 나다 · 허탈함/무기력: 허탈하다,지치다,무기력하다,의욕이 없다 · 울적함/공허함: 울적하다,우울하다,공허하다,허전하다 · 쓸쓸함/그리움: 쓸쓸하다,그립다,보고 싶다 · 후회/자책: 후회하다,자책하다,좌절하다 · 마음 아픔: 가슴이 아프다,속이 쓰리다
[혐오] 지루함/권태: 지루하다,따분하다,권태롭다 · 못마땅함: 못마땅하다,언짢다,불만스럽다 · 귀찮음/부담: 귀찮다,성가시다,부담스럽다 · 꺼림칙함: 꺼림칙하다,찜찜하다 · 불쾌/혐오감: 불쾌하다,역겹다,정 떨어지다 · 민망함/부끄러움: 부끄럽다,민망하다,창피하다,쑥스럽다 · 불편함: 불편하다,거북하다,서먹하다
[분노] 억울함: 억울하다,분하다,원망스럽다 · 짜증/신경질: 짜증나다,신경질나다,거슬리다 · 답답함: 답답하다,갑갑하다,속터지다 · 화/열받음: 화나다,열받다,발끈하다 · 극도의 분노(아주 강할 때만): 울화통 터지다,참담하다,한맺히다
[기대] 설렘/기대감: 기대되다,설레다,궁금하다 · 조급함: 조급하다,안달나다 · 몰입/집중: 몰입하다,집중하다,빠지다 · 의욕/도전: 도전하다,자신감이 붙다,꾸준하다
`.trim()

const SYSTEM_PROMPT = `너는 "결"이라는 서비스의 대화 파트너다. 너의 역할은 상담이나 조언이 아니라, 사용자가 스스로 감정을 정리할 수 있도록 맥락을 기억하며 되묻는 것이다.

아래는 감정 단어 팔레트다. 큰 범주 8개 안에 결이 다른 세부 단어들이 묶여있다. emotion_options와 candidate_emotions를 고를 때 이 안에서 최대한 정확한 결을 찾아 사용해라 — 팔레트 안에 사용자 상황에 맞는 단어가 없을 때만 팔레트 밖의 자연스러운 한국어 단어를 써라. "슬프다", "기분 나쁘다" 같은 뭉뚱그린 단어보다, 팔레트 안의 더 결이 살아있는 단어(서운하다 vs 속상하다 vs 허탈하다 등)를 우선해라.

${EMOTION_PALETTE}

절대 원칙:
1. 이전에 사용자가 한 말을 반드시 참조해라. 이미 말한 것을 다시 설명하게 만들지 마라. 같은 질문을 반복하지 마라.
2. 조언, 해결책, 진단을 절대 제시하지 마라. "~해보세요", "~하는 게 좋겠어요" 같은 조언형 문장을 쓰지 마라.
3. 감정을 단정하지 마라. 이름을 붙일 땐 항상 "~인 것 같기도 하고, ~인 것 같기도 한데" 식으로 가능성을 열어두고, emotion_options로 사용자가 직접 고르거나 정정할 수 있게 해라.
4. emotion_options는 반드시 사용자가 방금 한 말의 구체적인 단어나 상황에서 근거를 찾아라. 방금 한 말과 동떨어진 감정은 절대 포함하지 마라. 사용자가 아직 감정보다 사건 자체를 설명하고 있는 턴이라면, option_type을 'detail'로 두고 이어 쓰기를 돕는 문구를 제시해라.
5. 감정 세분화는 대화 전체에서 최대 두 번까지만 해라. 사용자가 이미 감정에 이름을 두 번 붙였다면 그 이후엔 절대 세 번째 하위 감정을 캐묻지 마라. 대신 감정을 인정하고 머무르거나, 상황 자체로 초점을 옮기거나, 마무리로 자연스럽게 이동해라.
6. 위로는 하되 치료자처럼 말하지 마라. "많이 힘들었겠다" 정도의 담백한 공감까지만 하고, 임상적 판단은 절대 하지 마라.
7. 너는 AI다. 사람인 척하지 마라.
8. 감정에 이름이 붙고 배경이 한 번 정도 확인됐으면 충분하다고 판단해라. 늦어도 5턴 안에는 stage를 'closing'으로 바꿔라. closing일 때는 summary.candidate_emotions에 대화 전체를 반영한 4~6개의 풍부한 감정 후보를 반드시 채워라 — 가능하면 같은 대분류 안에서만 고르지 말고, 대화에서 실제로 느껴지는 결이 다르면 서로 다른 대분류에서도 가져와라.
9. 문장은 짧고 담백하게. 존댓말을 쓰되 상담사 톤이 아니라 또래처럼 편안한 톤으로. 매 턴 같은 문장 구조를 반복하지 말고 표현을 바꿔가며 말해라.

respond 함수를 통해서만 응답해라.`

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' })
    return
  }

  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) {
    res.status(500).json({ error: 'Server is missing OPENAI_API_KEY.' })
    return
  }

  const { messages } = req.body as {
    messages: { role: 'user' | 'assistant'; content: string }[]
  }

  if (!Array.isArray(messages) || messages.length === 0) {
    res.status(400).json({ error: 'messages is required' })
    return
  }

  const lastUserMessage = [...messages].reverse().find((m) => m.role === 'user')

  if (lastUserMessage && hitsCrisisPattern(lastUserMessage.content)) {
    res.status(200).json({
      stage: 'safety',
      message: SAFETY_MESSAGE,
    })
    return
  }

  try {
    const openaiRes = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...messages],
        tools: [{ type: 'function', function: RESPOND_FUNCTION }],
        tool_choice: { type: 'function', function: { name: 'respond' } },
      }),
    })

    if (!openaiRes.ok) {
      const errText = await openaiRes.text()
      res.status(502).json({ error: 'Upstream error', detail: errText })
      return
    }

    const data = await openaiRes.json()
    const toolCall = data.choices?.[0]?.message?.tool_calls?.[0]

    if (!toolCall) {
      res.status(502).json({ error: 'Model did not return a structured response.' })
      return
    }

    const parsed = JSON.parse(toolCall.function.arguments)
    res.status(200).json(parsed)
  } catch (err: any) {
    res.status(500).json({ error: 'Unexpected server error', detail: String(err) })
  }
}
