import { NextFunction, Request, Response } from 'express';
import { randomUUID as uuidv4 } from 'crypto';
import { metrics } from '../lib/metrics';

export function requestIdMiddleware(req: Request, res: Response, next: NextFunction) {
  const reqId = (req.headers['x-request-id'] as string) || (req.headers['x-correlation-id'] as string) || uuidv4();
  (req as Request & { requestId: string }).requestId = reqId;
  res.setHeader('x-request-id', reqId);
  metrics.httpRequestsTotal += 1;
  res.on('finish', () => {
    if (res.statusCode >= 500) {
      metrics.httpErrorsTotal += 1;
    }
  });
  next();
}
