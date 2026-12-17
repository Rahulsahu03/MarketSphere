import dotenv from 'dotenv';
dotenv.config();

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || process.env.API_PORT || 4000),
  databaseUrl: process.env.DATABASE_URL || '',
  redisUrl: process.env.REDIS_URL || '',
  useInMemoryStore: process.env.USE_IN_MEMORY_STORE === 'true' || process.env.NODE_ENV === 'test',
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || 'dev-only-access-secret-do-not-use-in-prod',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'dev-only-refresh-secret-do-not-use-in-prod',
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  pythonEngineUrl: process.env.PYTHON_ENGINE_URL || 'http://localhost:8000',
  paymentWebhookSecret: process.env.PAYMENT_WEBHOOK_SECRET || 'sandbox_payment_whsec_dev',
  shippingWebhookSecret: process.env.SHIPPING_WEBHOOK_SECRET || 'sandbox_shipping_whsec_dev',
  aiEnabled: process.env.AI_ENABLED !== 'false',
  aiProvider: process.env.AI_PROVIDER || 'mock',
  aiModel: process.env.AI_MODEL || 'gpt-4o-mini',
  openaiApiKey: process.env.OPENAI_API_KEY || '',
  openaiBaseUrl: process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
  aiMaxTokens: Number(process.env.AI_MAX_TOKENS || 1024),
  aiTimeoutMs: Number(process.env.AI_TIMEOUT_MS || 8000),
  aiPromptVersion: process.env.AI_PROMPT_VERSION || 'v1.0.0',
  aiCostBudgetUsdDaily: Number(process.env.AI_COST_BUDGET_USD_DAILY || 25.0),
};
