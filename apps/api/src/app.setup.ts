import type { INestApplication } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { ApiErrorBody } from '@helio/shared';

const ROUTE_NOT_FOUND: ApiErrorBody = {
  error: {
    code: 'NOT_FOUND',
    message: 'Route not found',
  },
};
/** Shared by main.ts and the integration tests, so tests run the app we ship. */
export async function configureApp(app: INestApplication): Promise<void> {
  app.setGlobalPrefix('api/v1', {
    exclude: ['health/live', 'health/ready'],
  });

  await app.init();

  app
    .getHttpAdapter()
    .getInstance()
    .use((_req: Request, res: Response) => {
      res.status(404).json(ROUTE_NOT_FOUND);
    });
}
