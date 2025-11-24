export interface CalendarEvent {
  id: string
  title: string
  startDate: Date
  endDate: Date
  description?: string
  color?: string
}

export interface VoiceParseRequest {
  transcript: string
  conversationHistory?: ConversationMessage[]
}

export interface ConversationMessage {
  role: 'user' | 'assistant' | 'system'
  content: string
}

export interface EventParseResult {
  date: string | null // YYYY-MM-DD 형식
  time: string | null // HH:MM 형식 (24시간)
  title: string | null
  missing: ('date' | 'time' | 'title')[]
  question: string | null
  complete: boolean
}

export interface ApiResponse<T = any> {
  success: boolean
  data?: T
  error?: string
  message?: string
}
