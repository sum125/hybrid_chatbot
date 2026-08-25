export type Role = 'user' | 'ai'

export interface ChatMessage {
  role: Role
  content: string
}

export interface SummaryPayload {
  emotions: string[]
  cause: string
  one_line: string
  userDefinedEmotion?: string
  candidate_emotions?: string[]
}

export type Stage = 'dialogue' | 'closing' | 'safety'

export interface AssistantTurn {
  stage: Stage
  message: string
  option_type?: 'emotion' | 'detail'
  emotion_options?: string[]
  summary?: SummaryPayload
}
