import type { ErrorRequestHandler } from 'express';
import { env } from '../config/env.js';
import { AppError } from '../utils/app-error.js';
import { ZodError } from 'zod';

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  const isAppError = error instanceof AppError;
  const isValidationError = error instanceof ZodError;
  const isInvalidJson = error instanceof SyntaxError && 'status' in error && error.status === 400;
  const statusCode = isValidationError || isInvalidJson ? 400 : isAppError ? error.statusCode : 500;
  const message = isValidationError ? 'Revisá los datos ingresados.'
    : isInvalidJson ? 'El cuerpo de la solicitud no es válido.'
    : isAppError ? error.message : 'No se pudo completar la solicitud. Intentá nuevamente.';

  if (statusCode >= 500) {
    console.error('[error]', error);
  }

  res.status(statusCode).json({
    error: {
      message,
      statusCode,
      ...(isValidationError ? {
        campos: Object.fromEntries(error.issues.map((issue) => [issue.path.join('.'), issue.message])),
      } : {}),
      ...(env.NODE_ENV !== 'production' && error instanceof Error
        ? { stack: error.stack }
        : {}),
    },
  });
};
