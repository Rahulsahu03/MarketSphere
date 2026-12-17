import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { errorHandler } from './lib/errors';
import { metrics } from './lib/metrics';
import { requestIdMiddleware } from './middleware/requestId';
import { aiRouter } from './routes/ai';
import { authRouter } from './routes/auth';
import { cartRouter } from './routes/cart';
import { catalogRouter } from './routes/catalog';
import { checkoutRouter } from './routes/checkout';
import { ordersRouter } from './routes/orders';
import { sellersRouter } from './routes/sellers';
import { webhooksRouter } from './routes/webhooks';
import { objectStorageAdapter } from './services/integrationAdapters';
import { requireAuth } from './middleware/auth';
import { z } from 'zod';
import { validateBody } from './middleware/validate';

const swaggerSpec = {
  openapi: '3.0.3',
  info: {
    title: 'MarketSphere Commerce API',
    version: '1.0.0',
    description: 'Multi-Vendor Commerce, Inventory, Order, Payment, and AI Gateway API',
  },
  servers: [{ url: '/api/v1' }],
  paths: {
    '/auth/login': { post: { summary: 'Authenticate user and issue JWT pair' } },
    '/catalog/products': { get: { summary: 'List paginated active products' }, post: { summary: 'Create seller product' } },
    '/checkout': { post: { summary: 'Idempotent checkout with atomic stock reservation' } },
    '/orders': { get: { summary: 'List orders scoped by role' } },
    '/ai/chat': { post: { summary: 'Grounded AI assistant query' } },
  },
};

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(helmet());
  const allowedOrigins = process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim())
    : '*';
  app.use(cors({ origin: allowedOrigins, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(requestIdMiddleware);

  const apiLimiter = rateLimit({
    windowMs: 60_000,
    max: process.env.NODE_ENV === 'test' ? 10000 : 120,
    standardHeaders: true,
    legacyHeaders: false,
    validate: { xForwardedForHeader: false },
  });
  app.use('/api', apiLimiter);

  // Health, readiness, metrics
  app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'marketsphere-api', uptime: process.uptime() }));
  app.get('/ready', (_req, res) => res.json({ status: 'ready' }));
  app.get('/metrics', (_req, res) => {
    res.setHeader('Content-Type', 'text/plain; version=0.0.4');
    res.send(metrics.toPrometheus());
  });

  // Swagger & OpenAPI spec (CDN-backed Swagger UI so serverless bundles stay lightweight)
  app.get('/api/docs.json', (_req, res) => res.json(swaggerSpec));
  app.get('/api/docs', (_req, res) => {
    res.setHeader('Content-Type', 'text/html');
    res.send(`<!DOCTYPE html><html><head><title>MarketSphere API Docs</title><link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" /></head><body><div id="swagger-ui"></div><script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script><script>window.ui = SwaggerUIBundle({ url: '/api/docs.json', dom_id: '#swagger-ui' });</script></body></html>`);
  });

  // v1 API routes
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/catalog', catalogRouter);
  app.use('/api/v1/sellers', sellersRouter);
  app.use('/api/v1/cart', cartRouter);
  app.use('/api/v1/checkout', checkoutRouter);
  app.use('/api/v1/orders', ordersRouter);
  app.use('/api/v1/webhooks', webhooksRouter);
  app.use('/api/v1/ai', aiRouter);

  // Safe upload endpoint (Assessment 04 & 08)
  app.post(
    '/api/v1/uploads',
    requireAuth,
    validateBody(z.object({ filename: z.string().min(1), mimeType: z.string().min(3), sizeBytes: z.number().int() })),
    (req, res, next) => {
      try {
        const result = objectStorageAdapter.validateAndStoreUpload(req.body);
        return res.status(201).json(result);
      } catch (err) {
        return next(err);
      }
    }
  );

  app.use(errorHandler);
  return app;
}

const app = createApp();
export default app;
