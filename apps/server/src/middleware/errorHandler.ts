import { Prisma } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { AppError, isDatabaseConnectionError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: 'Endpoint not found.',
    },
  });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
      ...(err.errors !== undefined ? { errors: err.errors } : {}),
      error: {
        code: err.code,
        message: err.message,
        ...(err.errors !== undefined ? { errors: err.errors } : {}),
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      res.status(409).json({
        error: {
          code: 'CONFLICT',
          message: 'A record with these unique details already exists.',
        },
      });
      return;
    }
    if (err.code === 'P2025') {
      res.status(404).json({
        error: {
          code: 'NOT_FOUND',
          message: 'Requested record was not found.',
        },
      });
      return;
    }
  }

  if (isDatabaseConnectionError(err)) {
    logger.error('Database connection error', {
      code: (err as { code?: string }).code ?? 'DB_UNAVAILABLE',
    });
    res.status(503).json({
      error: {
        code: 'DATABASE_UNAVAILABLE',
        message: 'Database service is temporarily unavailable. Please try again shortly.',
      },
    });
    return;
  }

  logger.error('Unhandled server error', {
    message: err instanceof Error ? err.message : String(err),
    ...(env.isProduction ? {} : { stack: err instanceof Error ? err.stack : undefined }),
  });

  res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: env.isProduction
        ? 'An unexpected internal error occurred.'
        : err instanceof Error
          ? err.message
          : 'An unexpected internal error occurred.',
    },
  });
}
