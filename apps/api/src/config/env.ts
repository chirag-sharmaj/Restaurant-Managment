import dotenv from 'dotenv';
dotenv.config();

export const env = {
  PORT: Number(process.env.PORT || 4000),
  NODE_ENV: process.env.NODE_ENV || 'development',
  JWT_SECRET: process.env.JWT_SECRET || 'dineflow-dev-jwt-secret-change-in-production-min-32-chars',
  WEBHOOK_SECRET: process.env.WEBHOOK_SECRET || 'dineflow-dev-webhook-hmac-secret-change-in-production',
  CORS_ORIGIN: (process.env.CORS_ORIGIN || 'http://localhost:5173,http://localhost:4173,file://')
    .split(',')
    .map((s) => s.trim()),
};
