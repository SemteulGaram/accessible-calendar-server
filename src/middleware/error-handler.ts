import type { Request, Response, NextFunction } from 'express'
import type { ApiResponse } from '../types/index.js'

export class AppError extends Error {
  constructor(
    public statusCode: number,
    message: string,
    public isOperational = true
  ) {
    super(message)
    Object.setPrototypeOf(this, AppError.prototype)
  }
}

export function errorHandler(
  err: Error | AppError,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  console.error('Error:', err)

  if (err instanceof AppError) {
    const response: ApiResponse = {
      success: false,
      error: err.message,
    }
    res.status(err.statusCode).json(response)
    return
  }

  // 예상치 못한 오류
  const response: ApiResponse = {
    success: false,
    error: 'Internal server error',
  }
  res.status(500).json(response)
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<any>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next)
  }
}
