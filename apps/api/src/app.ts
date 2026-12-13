import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { errorHandler } from './middleware/error';
import authRoutes from './routes/auth.routes';
import outletRoutes from './routes/outlet.routes';
import menuRoutes from './routes/menu.routes';
import sessionRoutes from './routes/session.routes';
import orderRoutes from './routes/order.routes';
import billingRoutes from './routes/billing.routes';
import webhookRoutes from './routes/webhook.routes';
import feedbackRoutes from './routes/feedback.routes';
import notificationRoutes from './routes/notification.routes';

export function createApp() {
  const app = express();

  app.use(helmet({ crossOriginResourcePolicy: false }));
  app.use(
    cors({
      origin: true,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use('/api', apiLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'dineflow-api', timestamp: new Date().toISOString() });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/outlets', outletRoutes);
  app.use('/api/menu', menuRoutes);
  app.use('/api/sessions', sessionRoutes);
  app.use('/api/orders', orderRoutes);
  app.use('/api/bills', billingRoutes);
  app.use('/api/webhooks', webhookRoutes);
  app.use('/api/feedback', feedbackRoutes);
  app.use('/api/notifications', notificationRoutes);

  app.use(errorHandler);
  return app;
}
