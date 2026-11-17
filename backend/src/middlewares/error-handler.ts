import type { ErrorRequestHandler } from 'express';
import { env } from '../config/env.js';
import { AppError } from '../utils/app-error.js';

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  const isAppError = error instanceof AppError;
  const statusCode = isAppError ? error.statusCode : 500;
  const message = isAppError ? error.message : 'Internal server error';

  if (!isAppError || statusCode >= 500) {
    console.error('[error]', error);
  }

  res.status(statusCode).json({
    error: {
      message,
      statusCode,
      ...(env.NODE_ENV !== 'production' && error instanceof Error
        ? { stack: error.stack }
        : {}),
    },
  });
};
