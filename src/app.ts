import express from 'express'
import cors from 'cors'
import { config } from './config/env.js'
import { errorHandler } from './middleware/error-handler.js'
import voiceRouter from './controllers/voice.controller.js'

const app = express()

// Middleware
app.use(cors({
  origin: config.cors.allowedOrigins,
  credentials: true,
}))
app.use(express.json())
app.use(express.urlencoded({ extended: true }))

// Request logging (개발 환경)
if (config.nodeEnv === 'development') {
  app.use((req, res, next) => {
    console.log(`${req.method} ${req.path}`)
    next()
  })
}

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'Accessible Calendar Server is running',
    timestamp: new Date().toISOString(),
  })
})

// API Routes
app.use('/api/voice', voiceRouter)

// 404 Handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: 'Route not found',
  })
})

// Error Handler (마지막에 위치)
app.use(errorHandler)

export default app
