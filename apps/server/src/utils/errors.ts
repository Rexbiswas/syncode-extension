export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class BadRequestError extends AppError {
  constructor(message: string, code = 'BAD_REQUEST', details?: unknown) {
    super(400, code, message, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required.', code = 'UNAUTHORIZED') {
    super(401, code, message);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to perform this action.', code = 'FORBIDDEN') {
    super(403, code, message);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found.', code = 'NOT_FOUND') {
    super(404, code, message);
  }
}

export class ConflictError extends AppError {
  constructor(message: string, code = 'CONFLICT') {
    super(409, code, message);
  }
}

export class TooManyRequestsError extends AppError {
  constructor(message = 'Too many requests. Please try again later.', code = 'RATE_LIMITED') {
    super(429, code, message);
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(
    message = 'Database service is temporarily unavailable.',
    code = 'DATABASE_UNAVAILABLE'
  ) {
    super(503, code, message);
  }
}

const DB_CONNECTION_ERROR_CODES = new Set(['P1001', 'P1002', 'P1008', 'P1017', 'ECONNREFUSED']);

export function isDatabaseConnectionError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return false;
  }
  const candidate = err as { name?: unknown; code?: unknown; message?: unknown };
  if (candidate.name === 'PrismaClientInitializationError') {
    return true;
  }
  if (typeof candidate.code === 'string' && DB_CONNECTION_ERROR_CODES.has(candidate.code)) {
    return true;
  }
  if (
    typeof candidate.message === 'string' &&
    (candidate.message.includes("Can't reach database server") ||
      candidate.message.includes('Connection refused') ||
      candidate.message.includes('ECONNREFUSED'))
  ) {
    return true;
  }
  return false;
}
