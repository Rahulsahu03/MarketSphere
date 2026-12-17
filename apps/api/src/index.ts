import { createApp } from './app';
import { env } from './config/env';
import { logger } from './lib/logger';

const app = createApp();

if (!process.env.VERCEL) {
  const server = app.listen(env.port, () => {
    logger.info(`MarketSphere API listening on port ${env.port}`, { env: env.nodeEnv });
  });

  function shutdown(signal: string) {
    logger.info(`Received ${signal}, shutting down gracefully...`);
    server.close(() => {
      logger.info('HTTP server closed.');
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

export default app;
if (typeof module !== 'undefined' && module.exports) {
  module.exports = Object.assign(app, { default: app });
}
