import app from './app.js'
import { config, validateEnv } from './config/env.js'

// 환경 변수 검증
validateEnv()

const PORT = config.port

app.listen(PORT, () => {
  console.log('🚀 Accessible Calendar Server Started!')
  console.log(`📡 Server running on http://localhost:${PORT}`)
  console.log(`🌍 Environment: ${config.nodeEnv}`)
  console.log(`✅ CORS allowed origins: ${config.cors.allowedOrigins.join(', ')}`)
  console.log(`🔑 OpenAI API Key: ${config.openai.apiKey ? '✅ Set' : '❌ Not set'}`)
  console.log('\n📍 Available endpoints:')
  console.log(`   GET  /health`)
  console.log(`   POST /api/voice/parse`)
  console.log('\nPress Ctrl+C to stop the server')
})

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('\n👋 SIGTERM received, shutting down gracefully...')
  process.exit(0)
})

process.on('SIGINT', () => {
  console.log('\n👋 SIGINT received, shutting down gracefully...')
  process.exit(0)
})
