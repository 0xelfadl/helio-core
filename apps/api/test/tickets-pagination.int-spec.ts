import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ListTicketsResponse, SortParam } from '@helio/shared';
import {
  createTestApp,
  resetDatabase,
  TestContext,
  TestUser,
} from './setup/test-app.js';

const T0 = Date.UTC(2026, 10, 1);
const MAX_PAGES = 100;

async function seedTieHeavyOrg(
  ctx: TestContext,
): Promise<{ orgId: string; agent: TestUser }> {
  const org = await ctx.prisma.organization.create({
    data: { id: randomUUID(), name: 'Ties Inc' },
  });
  const agent = await ctx.prisma.user.create({
    data: {
      id: randomUUID(),
      orgId: org.id,
      name: 'Agent',
      email: 'agent@ties.test',
      role: 'agent',
    },
  });
  await ctx.prisma.ticket.createMany({
    data: Array.from({ length: 137 }, (_, i) => ({
      id: randomUUID(),
      orgId: org.id,
      subject: `Ticket ${i}`,
      status: 'open' as const,
      requesterId: agent.id,
      // 60 tickets share ONE timestamp: more than two pages of ties
      createdAt: new Date(i < 60 ? T0 : T0 - i * 1000),
      // 4 updated_at values, about 34 tickets each: every group crosses a page boundary
      updatedAt: new Date(T0 + (i % 4) * 60_000),
    })),
  });
  return {
    orgId: org.id,
    agent: { id: agent.id, orgId: org.id, role: 'agent' },
  };
}

async function walkAll(
  ctx: TestContext,
  token: string,
  query: string,
): Promise<string[]> {
  const ids: string[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_PAGES; page++) {
    const res = await request(ctx.app.getHttpServer())
      .get(`/api/v1/tickets?${query}${cursor ? `&cursor=${cursor}` : ''}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const body = res.body as ListTicketsResponse;
    for (const ticket of body.data) ids.push(ticket.id);
    if (!body.pageInfo.hasNextPage) return ids;
    cursor = body.pageInfo.nextCursor;
  }
  throw new Error(
    `More than ${MAX_PAGES} pages: the cursor is probably not advancing`,
  );
}

async function referenceOrder(
  ctx: TestContext,
  orgId: string,
  sort: SortParam,
): Promise<string[]> {
  const rows = await ctx.prisma.ticket.findMany({
    where: { orgId },
    select: { id: true, createdAt: true, updatedAt: true },
  });
  const field = sort === '-updatedAt' ? 'updatedAt' : 'createdAt';
  const direction = sort === 'createdAt' ? 1 : -1;
  return rows
    .sort((a, b) => {
      const byTime = a[field].getTime() - b[field].getTime();
      const byId = a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
      return direction * (byTime !== 0 ? byTime : byId);
    })
    .map((row) => row.id);
}

describe('GET /api/v1/tickets: pagination', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(async () => {
    await ctx.app.close();
  });
  beforeEach(async () => {
    await resetDatabase(ctx.prisma);
  });

  it.each<SortParam>(['-createdAt', 'createdAt', '-updatedAt'])(
    'walks every page with sort=%s: no gaps, no duplicates, correct order',
    async (sort) => {
      const { orgId, agent } = await seedTieHeavyOrg(ctx);
      const walked = await walkAll(
        ctx,
        ctx.tokenFor(agent),
        `sort=${sort}&limit=25`,
      );
      expect(walked).toEqual(await referenceOrder(ctx, orgId, sort));
    },
  );
});
