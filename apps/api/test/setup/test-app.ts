import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/app.setup.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import type { Role } from '../../src/auth/auth.types.js';
import { TEST_ENV } from './test-env.js';

export interface TestUser {
  id: string;
  orgId: string;
  role: Role;
}

export interface TestContext {
  app: INestApplication;
  prisma: PrismaService;
  tokenFor: (user: TestUser) => string;
}

export async function createTestApp(): Promise<TestContext> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleRef.createNestApplication({ logger: false });
  await configureApp(app);

  const jwt = new JwtService({ secret: TEST_ENV.JWT_SECRET });
  const tokenFor = (user: TestUser) =>
    jwt.sign(
      { sub: user.id, org_id: user.orgId, role: user.role },
      {
        algorithm: 'HS256',
        issuer: TEST_ENV.JWT_ISSUER,
        audience: TEST_ENV.JWT_AUDIENCE,
        expiresIn: 300,
      },
    );

  return { app, prisma: app.get(PrismaService), tokenFor };
}

export async function resetDatabase(prisma: PrismaService): Promise<void> {
  const rows = await prisma.$queryRaw<
    { db: string }[]
  >`SELECT current_database() AS db`;
  const db = rows[0]?.db;
  if (!db?.endsWith('_test')) throw new Error(`Refusing to truncate "${db}"`);
  await prisma.$executeRaw`TRUNCATE TABLE tickets, users, organizations`;
}
