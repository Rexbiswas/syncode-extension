import { NextFunction, Request, Response } from 'express';
import { ZodSchema } from 'zod';
import { BadRequestError, FieldValidationError } from '../utils/errors.js';

export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const errors: FieldValidationError[] = result.error.issues.map((issue) => ({
        field: issue.path.length > 0 ? issue.path.join('.') : 'body',
        message: issue.message,
      }));
      next(
        new BadRequestError(
          'Validation failed',
          'VALIDATION_ERROR',
          result.error.flatten().fieldErrors,
          errors
        )
      );
      return;
    }
    req.body = result.data;
    next();
  };
}

export function validateParams<T>(schema: ZodSchema<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.params);
    if (!result.success) {
      const errors: FieldValidationError[] = result.error.issues.map((issue) => ({
        field: issue.path.length > 0 ? issue.path.join('.') : 'params',
        message: issue.message,
      }));
      next(
        new BadRequestError(
          'Invalid route parameters.',
          'VALIDATION_ERROR',
          result.error.flatten().fieldErrors,
          errors
        )
      );
      return;
    }
    req.params = result.data as unknown as Request['params'];
    next();
  };
}
