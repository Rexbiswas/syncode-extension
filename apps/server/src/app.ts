import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { apiRateLimiter } from './middleware/rateLimiter.js';
import { requestLogger } from './middleware/requestLogger.js';
import { authRouter } from './routes/auth.routes.js';
import { healthRouter } from './routes/health.routes.js';
import { invitationRouter } from './routes/invitation.routes.js';
import { resetPageRouter } from './routes/resetPage.routes.js';
import { roomRouter } from './routes/room.routes.js';
import { userRouter } from './routes/user.routes.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        // Allow requests with no Origin header (e.g. VS Code extension host, curl, Supertest)
        if (!origin || env.corsOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('Origin not allowed by CORS policy'));
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '256kb' }));
  app.use(cookieParser());
  app.use(requestLogger);
  app.use('/api', apiRateLimiter);

  app.use('/health', healthRouter);
  app.use('/', resetPageRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/users', userRouter);
  app.use('/api/rooms', roomRouter);
  app.use('/api/invitations', invitationRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
