import { Router } from 'express'
import type { Request, Response } from 'express'
import {
  parseEventFromVoice,
  parseEventUpdate,
  classifyIntent,
  searchEvents,
  summarizeEvents,
} from '../services/openai.service.js'
import { asyncHandler, AppError } from '../middleware/error-handler.js'
import type { VoiceParseRequest, ApiResponse, EventParseResult } from '../types/index.js'

const router: Router = Router()

/**
 * POST /api/voice/parse
 * 음성 인식 텍스트에서 일정 정보를 추출합니다.
 */
router.post(
  '/parse',
  asyncHandler(async (req: Request, res: Response) => {
    const { transcript, conversationHistory = [] }: VoiceParseRequest = req.body

    // 입력 검증
    if (!transcript || typeof transcript !== 'string') {
      throw new AppError(400, 'transcript is required and must be a string')
    }

    if (transcript.trim().length === 0) {
      throw new AppError(400, 'transcript cannot be empty')
    }

    // OpenAI로 일정 정보 추출
    const result: EventParseResult = await parseEventFromVoice(transcript, conversationHistory)

    const response: ApiResponse<EventParseResult> = {
      success: true,
      data: result,
      message: result.complete
        ? '일정 정보를 모두 추출했습니다.'
        : `${result.missing.length}개의 정보가 필요합니다.`,
    }

    res.json(response)
  })
)

/**
 * POST /api/voice/classify
 * 음성 입력의 의도(intent)를 분류합니다.
 */
router.post(
  '/classify',
  asyncHandler(async (req: Request, res: Response) => {
    const { transcript }: { transcript: string } = req.body

    // 입력 검증
    if (!transcript || typeof transcript !== 'string') {
      throw new AppError(400, 'transcript is required and must be a string')
    }

    if (transcript.trim().length === 0) {
      throw new AppError(400, 'transcript cannot be empty')
    }

    // OpenAI로 의도 분류
    const result = await classifyIntent(transcript)

    const response: ApiResponse = {
      success: true,
      data: result,
      message: `Intent: ${result.intent} (confidence: ${result.confidence})`,
    }

    res.json(response)
  })
)

/**
 * POST /api/voice/parse-update
 * 음성 인식 텍스트에서 일정 수정 정보를 추출합니다.
 */
router.post(
  '/parse-update',
  asyncHandler(async (req: Request, res: Response) => {
    const { transcript, conversationHistory }: VoiceParseRequest = req.body

    // 입력 검증
    if (!transcript || typeof transcript !== 'string') {
      throw new AppError(400, 'transcript is required and must be a string')
    }

    if (transcript.trim().length === 0) {
      throw new AppError(400, 'transcript cannot be empty')
    }

    // OpenAI로 일정 수정 정보 추출
    const result = await parseEventUpdate(transcript, conversationHistory || [])

    const response: ApiResponse = {
      success: true,
      data: result,
      message: result.complete
        ? '일정 수정 정보를 모두 수집했습니다.'
        : `${result.missing.length}개의 정보가 필요합니다.`,
    }

    res.json(response)
  })
)

/**
 * POST /api/voice/search
 * 일정 검색 (AI 기반 자연어 검색)
 */
router.post(
  '/search',
  asyncHandler(async (req: Request, res: Response) => {
    const { query, events }: { query: string; events: any[] } = req.body

    // 입력 검증
    if (!query || typeof query !== 'string') {
      throw new AppError(400, 'query is required and must be a string')
    }

    if (!Array.isArray(events)) {
      throw new AppError(400, 'events must be an array')
    }

    // AI로 일정 검색
    const result = await searchEvents(query, events)

    const response: ApiResponse = {
      success: true,
      data: result,
      message: result.message,
    }

    res.json(response)
  })
)

/**
 * POST /api/voice/summarize
 * 일정 요약 (AI 기반 지능형 요약)
 */
router.post(
  '/summarize',
  asyncHandler(async (req: Request, res: Response) => {
    const { query, events }: { query: string; events: any[] } = req.body

    // 입력 검증
    if (!query || typeof query !== 'string') {
      throw new AppError(400, 'query is required and must be a string')
    }

    if (!Array.isArray(events)) {
      throw new AppError(400, 'events must be an array')
    }

    // AI로 일정 요약
    const result = await summarizeEvents(query, events)

    const response: ApiResponse = {
      success: true,
      data: result,
      message: result.summary,
    }

    res.json(response)
  })
)

/**
 * GET /api/voice/test
 * OpenAI API 연결 테스트
 */
router.get(
  '/test',
  asyncHandler(async (_req: Request, res: Response) => {
    const { testOpenAIConnection } = await import('../services/openai.service.js')
    const isConnected = await testOpenAIConnection()

    if (!isConnected) {
      throw new AppError(503, 'OpenAI API connection failed')
    }

    const response: ApiResponse = {
      success: true,
      message: 'OpenAI API is working correctly',
    }

    res.json(response)
  })
)

export default router
