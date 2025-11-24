import OpenAI from 'openai'
import { config } from '../config/env.js'
import type { EventParseResult, ConversationMessage } from '../types/index.js'

const openai = new OpenAI({
  baseURL: config.openai.apiUrl,
  apiKey: config.openai.apiKey,
})

/**
 * 현재 날짜를 기준으로 상대 날짜를 절대 날짜로 변환하기 위한 시스템 프롬프트
 */
function createSystemPrompt(): string {
  const today = new Date()
  const todayStr = today.toISOString().split('T')[0] // YYYY-MM-DD
  const dayOfWeek = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'][today.getDay()]

  return `당신은 한국어 음성 명령에서 캘린더 일정 정보를 추출하는 AI 어시스턴트입니다.

**오늘 날짜**: ${todayStr} (${dayOfWeek})

사용자의 음성 입력에서 다음 3가지 필수 정보를 추출해야 합니다:
1. **일정 날짜** (date) - YYYY-MM-DD 형식
2. **일정 시간** (time) - HH:MM 형식 (24시간제)
3. **일정 내용** (title) - 일정 제목/설명

**날짜 처리 규칙**:
- "오늘" → ${todayStr}
- "내일" → 오늘 다음 날
- "모레" → 오늘 다음다음 날
- "다음 주 월요일" → 오늘 이후 첫 번째 월요일
- "12월 25일" → ${today.getFullYear()}-12-25
- "2025년 1월 1일" → 2025-01-01

**시간 처리 규칙**:
- "오전 10시" → "10:00"
- "오후 3시" → "15:00"
- "오후 3시 30분" → "15:30"
- "14시" → "14:00"
- "저녁 7시" → "19:00"

**응답 형식 (반드시 JSON만 반환)**:
{
  "date": "YYYY-MM-DD" 또는 null,
  "time": "HH:MM" 또는 null,
  "title": "일정 제목" 또는 null,
  "missing": ["date", "time", "title"] 중 누락된 항목들,
  "question": "다음으로 물어볼 질문" 또는 null,
  "complete": true 또는 false
}

**질문 우선순위**: date → time → title 순서로 물어보세요.

**예시 1**:
입력: "내일 오후 3시에 치과 예약"
출력: {
  "date": "${new Date(today.getTime() + 86400000).toISOString().split('T')[0]}",
  "time": "15:00",
  "title": "치과 예약",
  "missing": [],
  "question": null,
  "complete": true
}

**예시 2**:
입력: "일정 추가"
출력: {
  "date": null,
  "time": null,
  "title": null,
  "missing": ["date", "time", "title"],
  "question": "언제 일정을 추가하시겠습니까?",
  "complete": false
}

**예시 3**:
사용자가 "내일"이라고 답한 경우:
출력: {
  "date": "${new Date(today.getTime() + 86400000).toISOString().split('T')[0]}",
  "time": null,
  "title": null,
  "missing": ["time", "title"],
  "question": "몇 시로 설정하시겠습니까?",
  "complete": false
}

**중요**: 반드시 유효한 JSON만 반환하고, 추가 설명이나 마크다운은 포함하지 마세요.`
}

/**
 * 음성 명령에서 일정 정보를 추출합니다.
 */
export async function parseEventFromVoice(
  transcript: string,
  conversationHistory: ConversationMessage[] = []
): Promise<EventParseResult> {
  try {
    const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
      {
        role: 'system',
        content: createSystemPrompt(),
      },
      ...conversationHistory.map((msg) => ({
        role: msg.role as 'user' | 'assistant' | 'system',
        content: msg.content,
      })),
      {
        role: 'user',
        content: transcript,
      },
    ]

    const response = await openai.chat.completions.create({
      model: config.openai.model,
      messages,
      response_format: config.openai.forceJson
        ? { type: 'json_object' }
        : undefined,
      temperature: config.openai.temperature,
      max_tokens: config.openai.maxTokens,
    })

    const content = response.choices[0]?.message?.content
    if (!content) {
      throw new Error('OpenAI API returned empty response')
    }

    const jsonBlockRegex = /```(?:json)?([\s\S]*?)```/
    const match = content.match(jsonBlockRegex)
    const jsonString = match ? match[1].trim() : content.trim()
    console.log(`[OpenAI Response]\n${jsonString}`)

    const result: EventParseResult = JSON.parse(jsonString)

    // 결과 검증
    if (!result || typeof result !== 'object') {
      throw new Error('Invalid response format from OpenAI')
    }

    // missing 배열이 없으면 생성
    if (!Array.isArray(result.missing)) {
      result.missing = []
      if (!result.date) result.missing.push('date')
      if (!result.time) result.missing.push('time')
      if (!result.title) result.missing.push('title')
    }

    // complete 플래그 설정
    result.complete = result.missing.length === 0

    return result
  } catch (error) {
    console.error('OpenAI API error:', error)
    throw error
  }
}

/**
 * 음성 입력의 의도(intent)를 분류합니다.
 * "15일 치과 예약" 같은 입력이 일정 추가 의도인지 판별합니다.
 */
export async function classifyIntent(transcript: string): Promise<{
  intent: 'ADD_EVENT' | 'UPDATE_EVENT' | 'SEARCH' | 'SUMMARIZE_EVENTS' |
          'GO_TO_TODAY' | 'NEXT_MONTH' | 'PREVIOUS_MONTH' |
          'VIEW_MONTH' | 'VIEW_WEEK' | 'VIEW_DAY' | 'UNKNOWN'
  confidence: number
  isEventData: boolean // 일정 데이터(날짜, 시간, 내용)를 포함하는지
}> {
  try {
    const systemPrompt = `당신은 한국어 음성 명령의 의도(intent)를 분류하는 AI입니다.

사용자의 음성 입력을 분석하여 다음 중 하나로 분류하세요:

1. **ADD_EVENT** - 일정을 추가하려는 의도
   - "일정 추가", "새 일정"
   - "15일 치과 예약", "내일 회의", "다음 주 목요일 저녁 식사" (날짜/시간/내용 포함)

2. **UPDATE_EVENT** - 일정을 수정하려는 의도
   - "일정 수정", "일정 변경", "일정 편집"
   - "치과 예약 시간 변경", "회의 시간을 3시로 변경"
   - "방금 추가한 일정 수정", "마지막 일정 변경"

3. **SEARCH** - 일정 검색
   - "일정 검색", "찾기", "일정 찾아줘"
   - "치과 예약 찾아줘", "회의 일정 언제야"
   - "내일 뭐 있어", "다음 주 일정"

4. **SUMMARIZE_EVENTS** - 일정 요약
   - "일정 요약", "오늘 일정", "이번 주 일정"
   - "앞으로 뭐 있어", "다가오는 일정"
   - "내 일정 알려줘", "일정 정리"

5. **GO_TO_TODAY** - 오늘 날짜로 이동
   - "오늘", "투데이"

6. **NEXT_MONTH** - 다음 달로 이동
   - "다음 달", "다음달"

7. **PREVIOUS_MONTH** - 이전 달로 이동
   - "이전 달", "지난 달"

8. **VIEW_MONTH** - 월간 보기
   - "월간 보기", "월간"

9. **VIEW_WEEK** - 주간 보기
   - "주간 보기", "주간"

10. **VIEW_DAY** - 일간 보기
   - "일간 보기", "일간"

11. **UNKNOWN** - 알 수 없는 명령

**중요**:
- 날짜, 시간, 일정 내용이 포함되고 "수정", "변경", "편집" 키워드가 없으면 ADD_EVENT로 분류하세요.
  예: "15일 치과 예약", "내일 오후 3시 미팅"
- "수정", "변경", "편집" 키워드가 있으면 UPDATE_EVENT로 분류하세요.
  예: "치과 예약 시간 변경", "회의를 4시로 수정"
- "찾아줘", "언제", "검색" 키워드가 있으면 SEARCH로 분류하세요.
  예: "치과 예약 찾아줘", "회의 일정 언제야"
- "요약", "알려줘", "오늘 일정", "이번 주 일정" 등은 SUMMARIZE_EVENTS로 분류하세요.
  예: "오늘 일정", "다가오는 일정 알려줘"

응답 형식 (JSON):
\`\`\`json
{
  "intent": "ADD_EVENT",
  "confidence": 0.95,
  "isEventData": true
}
\`\`\`

confidence는 0~1 사이의 값으로, 분류의 확실성을 나타냅니다.
isEventData는 입력에 날짜/시간/일정내용이 포함되어 있는지 여부입니다.`

    const response = await openai.chat.completions.create({
      model: config.openai.model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: transcript }
      ],
      response_format: config.openai.forceJson
        ? { type: 'json_object' }
        : undefined,
      temperature: 0.3, // 낮은 temperature로 일관성 확보
      max_tokens: config.openai.maxTokens,
    })

    const content = response.choices[0]?.message?.content
    if (!content) {
      throw new Error('OpenAI API returned empty response')
    }

    const jsonBlockRegex = /```(?:json)?([\s\S]*?)```/
    const match = content.match(jsonBlockRegex)
    let jsonString = match ? match[1].trim() : content.trim()
    // Force replace False -> false
    jsonString = jsonString.replace(/\bFalse\b/g, 'false').replace(/\bTrue\b/g, 'true')
    console.log(`[OpenAI Response]\n${jsonString}`)

    const result = JSON.parse(jsonString)
    console.log(`[Intent Classification] "${transcript}" → ${result.intent} (confidence: ${result.confidence})`)

    return result
  } catch (error) {
    console.error('Intent classification error:', error)
    // 에러 시 기본값 반환
    return {
      intent: 'UNKNOWN',
      confidence: 0,
      isEventData: false
    }
  }
}

/**
 * 음성 명령에서 일정 수정 정보를 추출합니다.
 */
export async function parseEventUpdate(
  transcript: string,
  conversationHistory: ConversationMessage[] = []
): Promise<{
  eventIdentifier: string | null // 일정 이름 또는 "최근", "마지막" 등
  updateFields: {
    date?: string | null // YYYY-MM-DD
    time?: string | null // HH:MM
    title?: string | null
  }
  missing: string[]
  question: string | null
  complete: boolean
}> {
  try {
    const today = new Date()
    const todayStr = today.toISOString().split('T')[0]
    const dayOfWeek = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'][today.getDay()]

    const systemPrompt = `당신은 한국어 음성 명령에서 캘린더 일정 수정 정보를 추출하는 AI 어시스턴트입니다.

**오늘 날짜**: ${todayStr} (${dayOfWeek})

사용자의 음성 입력에서 다음 정보를 추출해야 합니다:
1. **수정할 일정 식별자** (eventIdentifier) - 일정 이름 또는 "최근", "마지막", "방금" 등
2. **변경할 필드** (updateFields) - 날짜, 시간, 제목 중 변경하려는 항목

**시나리오 1: 최근 일정 수정**
- "방금 추가한 일정 수정"
- "마지막 일정 변경"
- "최근 일정 시간 변경"
→ eventIdentifier: "최근"

**시나리오 2: 이름으로 일정 찾아서 수정**
- "치과 예약 시간 변경"
- "팀 미팅을 4시로 변경"
→ eventIdentifier: "치과 예약" 또는 "팀 미팅"

**날짜/시간 처리 규칙**:
- "오늘" → ${todayStr}
- "내일" → 오늘 다음 날
- "오후 3시" → "15:00"
- "14시" → "14:00"

**응답 형식 (반드시 JSON만 반환)**:
{
  "eventIdentifier": "최근" | "일정이름" | null,
  "updateFields": {
    "date": "YYYY-MM-DD" | null,
    "time": "HH:MM" | null,
    "title": "새 제목" | null
  },
  "missing": ["eventIdentifier", "date", "time", "title"] 중 누락된 항목들,
  "question": "다음으로 물어볼 질문" | null,
  "complete": true | false
}

**예시 1**:
입력: "치과 예약 시간을 오후 4시로 변경"
출력: {
  "eventIdentifier": "치과 예약",
  "updateFields": {
    "time": "16:00"
  },
  "missing": [],
  "question": null,
  "complete": true
}

**예시 2**:
입력: "일정 수정"
출력: {
  "eventIdentifier": null,
  "updateFields": {},
  "missing": ["eventIdentifier"],
  "question": "어떤 일정을 수정하시겠습니까?",
  "complete": false
}

**예시 3**:
입력: "마지막 일정"
출력: {
  "eventIdentifier": "최근",
  "updateFields": {},
  "missing": ["updateFields"],
  "question": "무엇을 변경하시겠습니까?",
  "complete": false
}

**중요**: 반드시 유효한 JSON만 반환하고, 추가 설명이나 마크다운은 포함하지 마세요.`

    const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
      {
        role: 'system',
        content: systemPrompt,
      },
      ...conversationHistory.map((msg) => ({
        role: msg.role as 'user' | 'assistant' | 'system',
        content: msg.content,
      })),
      {
        role: 'user',
        content: transcript,
      },
    ]

    const response = await openai.chat.completions.create({
      model: config.openai.model,
      messages,
      response_format: config.openai.forceJson
        ? { type: 'json_object' }
        : undefined,
      temperature: config.openai.temperature,
      max_tokens: config.openai.maxTokens,
    })

    const content = response.choices[0]?.message?.content
    if (!content) {
      throw new Error('OpenAI API returned empty response')
    }

    const jsonBlockRegex = /```(?:json)?([\s\S]*?)```/
    const match = content.match(jsonBlockRegex)
    const jsonString = match ? match[1].trim() : content.trim()
    console.log(`[OpenAI Update Response]\n${jsonString}`)

    const result = JSON.parse(jsonString)

    // 결과 검증
    if (!result || typeof result !== 'object') {
      throw new Error('Invalid response format from OpenAI')
    }

    // missing 배열이 없으면 생성
    if (!Array.isArray(result.missing)) {
      result.missing = []
      if (!result.eventIdentifier) result.missing.push('eventIdentifier')
      if (!result.updateFields || Object.keys(result.updateFields).length === 0) {
        result.missing.push('updateFields')
      }
    }

    // complete 플래그 설정
    result.complete = result.missing.length === 0

    return result
  } catch (error) {
    console.error('OpenAI API error:', error)
    throw error
  }
}

/**
 * 일정 검색 (AI 기반 자연어 검색)
 */
export async function searchEvents(
  query: string,
  events: Array<{
    id: string
    title: string
    startDate: string
    endDate: string
    description?: string
  }>
): Promise<{
  results: Array<{
    id: string
    title: string
    startDate: string
    endDate: string
    description?: string
    relevanceScore: number
    reason: string
  }>
  message: string
}> {
  try {
    const systemPrompt = `당신은 캘린더 일정 검색 AI입니다.

사용자의 검색 쿼리와 일정 목록을 분석하여 관련성 있는 일정을 찾아주세요.

**검색 기능**:
- 제목, 설명, 날짜 기반 검색
- 자연어 쿼리 이해 (예: "내일 뭐 있어", "다음 주 회의")
- 부분 일치 및 유사도 검색
- 날짜 범위 필터링

**응답 형식 (JSON)**:
{
  "results": [
    {
      "id": "event-123",
      "title": "일정 제목",
      "startDate": "2025-11-15T10:00:00",
      "endDate": "2025-11-15T11:00:00",
      "description": "설명",
      "relevanceScore": 0.95,
      "reason": "검색어 '치과'가 제목에 포함됨"
    }
  ],
  "message": "2개의 일정을 찾았습니다."
}

**중요**:
- relevanceScore는 0~1 사이 값으로 검색 관련성을 나타냅니다.
- 0.3 이상인 결과만 포함하세요.
- relevanceScore 기준 내림차순 정렬하세요.
- reason은 왜 이 일정이 관련있는지 한국어로 설명하세요.`

    const response = await openai.chat.completions.create({
      model: config.openai.model,
      messages: [
        { role: 'system', content: systemPrompt },
        {
          role: 'user',
          content: `검색 쿼리: "${query}"\n\n일정 목록:\n${JSON.stringify(events, null, 2)}`,
        },
      ],
      response_format: config.openai.forceJson ? { type: 'json_object' } : undefined,
      temperature: 0.3,
      max_tokens: config.openai.maxTokens,
    })

    const content = response.choices[0]?.message?.content
    if (!content) {
      throw new Error('OpenAI API returned empty response')
    }

    const jsonBlockRegex = /```(?:json)?([\s\S]*?)```/
    const match = content.match(jsonBlockRegex)
    const jsonString = match ? match[1].trim() : content.trim()
    console.log(`[Search Events Response]\n${jsonString}`)

    const result = JSON.parse(jsonString)
    return result
  } catch (error) {
    console.error('Search events error:', error)
    throw error
  }
}

/**
 * 일정 요약 (AI 기반 지능형 요약)
 */
export async function summarizeEvents(
  query: string,
  events: Array<{
    id: string
    title: string
    startDate: string
    endDate: string
    description?: string
  }>
): Promise<{
  summary: string
  highlights: string[]
  eventCount: number
  timeRange: string
}> {
  try {
    const today = new Date()
    const todayStr = today.toISOString().split('T')[0]

    const systemPrompt = `당신은 캘린더 일정 요약 AI입니다.

**오늘 날짜**: ${todayStr}

사용자의 요청에 맞춰 일정을 분석하고 요약해주세요.

**요약 기능**:
- 시간순 정렬 및 그룹화
- 중요한 일정 하이라이트
- 날짜 범위 자동 판단
- 자연스러운 한국어 요약

**요청 예시**:
- "오늘 일정" → 오늘 날짜의 일정만
- "이번 주 일정" → 이번 주 일정
- "앞으로 뭐 있어" → 오늘 이후 가까운 일정
- "내 일정 알려줘" → 전체 일정 또는 다가오는 일정

**응답 형식 (JSON)**:
{
  "summary": "오늘은 총 3개의 일정이 있습니다. 오전 10시에 팀 미팅, 오후 3시에 치과 예약, 저녁 7시에 저녁 식사가 예정되어 있습니다.",
  "highlights": [
    "오전 10시 - 팀 미팅",
    "오후 3시 - 치과 예약",
    "저녁 7시 - 저녁 식사"
  ],
  "eventCount": 3,
  "timeRange": "오늘 (11월 15일)"
}

**중요**:
- summary는 자연스러운 한국어 문장으로 작성하세요.
- highlights는 시간순으로 정렬된 간단한 목록입니다.
- timeRange는 요약 대상 기간을 명시하세요.
- 일정이 없으면 "일정이 없습니다"라고 안내하세요.`

    const response = await openai.chat.completions.create({
      model: config.openai.model,
      messages: [
        { role: 'system', content: systemPrompt },
        {
          role: 'user',
          content: `요청: "${query}"\n\n일정 목록:\n${JSON.stringify(events, null, 2)}`,
        },
      ],
      response_format: config.openai.forceJson ? { type: 'json_object' } : undefined,
      temperature: 0.5,
      max_tokens: config.openai.maxTokens,
    })

    const content = response.choices[0]?.message?.content
    if (!content) {
      throw new Error('OpenAI API returned empty response')
    }

    const jsonBlockRegex = /```(?:json)?([\s\S]*?)```/
    const match = content.match(jsonBlockRegex)
    const jsonString = match ? match[1].trim() : content.trim()
    console.log(`[Summarize Events Response]\n${jsonString}`)

    const result = JSON.parse(jsonString)
    return result
  } catch (error) {
    console.error('Summarize events error:', error)
    throw error
  }
}

/**
 * OpenAI API 연결 테스트
 */
export async function testOpenAIConnection(): Promise<boolean> {
  try {
    const response = await openai.chat.completions.create({
      model: config.openai.model,
      messages: [{ role: 'user', content: 'Hello' }],
      max_tokens: 5,
    })
    return !!response.choices[0]?.message?.content
  } catch (error) {
    console.error('OpenAI connection test failed:', error)
    return false
  }
}
