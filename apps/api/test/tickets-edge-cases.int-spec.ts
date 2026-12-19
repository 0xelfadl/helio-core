import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';

import {
  createTestApp,
  resetDatabase,
  TestContext,
  TestUser,
} from './setup/test-app.js';
import type { Organization, Ticket } from '../src/generated/prisma/client.js';
import { randomUUID } from 'node:crypto';

type SeedTicketsResult = {
  org: Organization;
  user: TestUser;
  tickets: Ticket[];
};

async function seedTickets(
  ctx: TestContext,
  count: number,
): Promise<SeedTicketsResult> {
  const tickets: Ticket[] = [];
  const org = await ctx.prisma.organization.create({
    data: {
      id: randomUUID(),
      name: 'Organisation A',
    },
  });

  const userPrisma = await ctx.prisma.user.create({
    data: {
      id: randomUUID(),
      orgId: org.id,
      name: 'Agent A',
      email: 'agent-a@test.com',
      role: 'agent',
    },
  });
  for (let i = 0; i < count; i++) {
    const ticket = await ctx.prisma.ticket.create({
      data: {
        id: randomUUID(),
        orgId: org.id,
        subject: `Ticket A${i}`,
        status: 'open',
        priority: 'normal',
        requesterId: userPrisma.id,
        assigneeId: userPrisma.id,
      },
    });
    tickets.push(ticket);
  }
  return {
    org,
    user: {
      id: userPrisma.id,
      orgId: userPrisma.orgId,
      role: userPrisma.role,
    },
    tickets,
  };
}

describe('GET /api/v1/tickets: pagination edge cases', () => {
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

  it('walks all pages correctly when tickets are inserted and deleted during pagination', async () => {
    // Note:
    // This test verifies snapshot behavior for -createdAt.
    // If the sort were -updatedAt and an unseen ticket were updated
    // after page 1 was fetched, it could move ahead of the cursor and
    // be skipped during the remaining walk. This is the known limitation
    const { user, org, tickets } = await seedTickets(ctx, 60);
    const res = await request(ctx.app.getHttpServer())
      .get('/api/v1/tickets?limit=25')
      .set('Authorization', `Bearer ${ctx.tokenFor(user)}`)
      .expect(200);
    const cursor1 = res.body.pageInfo.nextCursor;
    expect(res.body.data).toHaveLength(25);
    expect(res.body.pageInfo.hasNextPage).toBe(true);
    expect(cursor1).toBeTruthy();
    const insertedTickets: Ticket[] = [];
    for (let i = 0; i < 10; i++) {
      const ticket = await ctx.prisma.ticket.create({
        data: {
          id: randomUUID(),
          orgId: org.id,
          subject: `New Ticket ${i}`,
          status: 'open',
          priority: 'normal',
          requesterId: user.id,
          assigneeId: user.id,
        },
      });
      insertedTickets.push(ticket);
    }
    const firstPageIds = new Set(
      res.body.data.map((t: { id: string }) => t.id),
    );

    const deletedTicket = tickets.find(
      (ticket) => !firstPageIds.has(ticket.id),
    )!;
    await ctx.prisma.ticket.delete({
      where: {
        id: deletedTicket.id,
      },
    });
    const allReturnedIds = res.body.data.map(
      (ticket: { id: string }) => ticket.id,
    );
    let cursor: string | null = cursor1;

    while (cursor !== null) {
      const page = await request(ctx.app.getHttpServer())
        .get(`/api/v1/tickets?limit=25&cursor=${cursor}`)
        .set('Authorization', `Bearer ${ctx.tokenFor(user)}`)
        .expect(200);
      allReturnedIds.push(
        ...page.body.data.map((ticket: { id: string }) => ticket.id),
      );
      cursor = page.body.pageInfo.nextCursor;
    }

    expect(new Set(allReturnedIds).size).toBe(allReturnedIds.length);
    expect(allReturnedIds).toHaveLength(tickets.length - 1);
    for (const ticket of tickets) {
      if (ticket.id === deletedTicket.id) {
        expect(allReturnedIds).not.toContain(ticket.id);
      } else {
        expect(allReturnedIds).toContain(ticket.id);
      }
    }

    for (const ticket of insertedTickets) {
      expect(allReturnedIds).not.toContain(ticket.id);
    }
  });

  it('returns hasNextPage=false on the second page when exactly 50 tickets match', async () => {
    const { user } = await seedTickets(ctx, 50);
    const res = await request(ctx.app.getHttpServer())
      .get('/api/v1/tickets?limit=25')
      .set('Authorization', `Bearer ${ctx.tokenFor(user)}`)
      .expect(200);
    const cursor = res.body.pageInfo.nextCursor;
    const rescursor = await request(ctx.app.getHttpServer())
      .get(`/api/v1/tickets?limit=25&cursor=${cursor}`)
      .set('Authorization', `Bearer ${ctx.tokenFor(user)}`)
      .expect(200);
    expect(res.body.data).toHaveLength(25);
    expect(res.body.pageInfo.hasNextPage).toBe(true);
    expect(res.body.pageInfo.nextCursor).toBeTruthy();

    expect(rescursor.body.data).toHaveLength(25);
    expect(rescursor.body.pageInfo.hasNextPage).toBe(false);
    expect(rescursor.body.pageInfo.nextCursor).toBeNull();
  });

  it('returns an empty result for an empty tenant', async () => {
    //arrange
    const { user } = await seedTickets(ctx, 0);
    //act
    const res = await request(ctx.app.getHttpServer())
      .get('/api/v1/tickets')
      .set('Authorization', `Bearer ${ctx.tokenFor(user)}`)
      .expect(200);
    //assert
    expect(res.body.data).toEqual([]);
    expect(res.body.data).toHaveLength(0);

    expect(res.body.pageInfo.hasNextPage).toBe(false);
    expect(res.body.pageInfo.nextCursor).toBeNull();
  });

  it('returns 401 when no token is provided', async () => {
    const res = await request(ctx.app.getHttpServer())
      .get('/api/v1/tickets')
      .expect(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
    expect(res.body.error.message).toBe('Missing or invalid token');
  });

  it('returns VALIDATION_FAILED when limit=0', async () => {
    const { user } = await seedTickets(ctx, 1);

    const res = await request(ctx.app.getHttpServer())
      .get('/api/v1/tickets?limit=0')
      .set('Authorization', `Bearer ${ctx.tokenFor(user)}`)
      .expect(400);
    expect(res.body.error.code).toBe('VALIDATION_FAILED');
    expect(res.body.error.message).toBe('Invalid query parameter: limit');
    expect(res.body.error.details.field).toBe('limit');
  });

  it('returns INVALID_CURSOR for a malformed cursor', async () => {
    const { user } = await seedTickets(ctx, 1);
    const res = await request(ctx.app.getHttpServer())
      .get('/api/v1/tickets?cursor=abcdertuioppo')
      .set('Authorization', `Bearer ${ctx.tokenFor(user)}`)
      .expect(400);
    expect(res.body.error.code).toBe('INVALID_CURSOR');
    expect(res.body.error.message).toBe(
      'The cursor is not valid for this query. Restart from the first page.',
    );
  });
});
