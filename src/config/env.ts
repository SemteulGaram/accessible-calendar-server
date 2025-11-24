import dotenv from 'dotenv'

// .env 파일 로드
dotenv.config()

export const config = {
  port: parseInt(process.env.PORT || '3001', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  openai: {
    apiUrl: process.env.OPENAI_API_URL || 'https://api.openai.com/v1',
    apiKey: process.env.OPENAI_API_KEY || '',
    model: process.env.OPENAI_MODEL || 'gpt-4o',
    temperature: parseFloat(process.env.OPENAI_TEMPERATURE || '0.7'),
    maxTokens: parseInt(process.env.OPENAI_MAX_TOKENS || '512', 10),
    forceJson: String(process.env.OPENAI_FORCE_JSON).toLowerCase() === 'true',
  },
  cors: {
    allowedOrigins: process.env.ALLOWED_ORIGINS?.split(',') || ['http://localhost:3000'],
  },
} as const

// 필수 환경 변수 검증
export function validateEnv(): void {
  const missingVars: string[] = []

  if (!config.openai.apiKey || config.openai.apiKey === 'your_openai_api_key_here') {
    missingVars.push('OPENAI_API_KEY')
  }

  if (missingVars.length > 0) {
    console.warn(
      `⚠️  Warning: Missing or invalid environment variables: ${missingVars.join(', ')}`
    )
    console.warn('   Please set them in the .env file')
  }
}
