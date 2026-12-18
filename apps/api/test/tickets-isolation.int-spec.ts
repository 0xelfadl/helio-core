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

type SeedTwoOrgsResult = {
  orgA: Organization;
  orgB: Organization;
  userA: TestUser;
  userB: TestUser;
  userC: TestUser;
  ticketsA: Ticket[];
  ticketsB: Ticket[];
};

async function seedTwoOrgs(ctx: TestContext): Promise<SeedTwoOrgsResult> {
  const orgA = await ctx.prisma.organization.create({
    data: {
      id: randomUUID(),
      name: 'Organization A',
    },
  });

  const orgB = await ctx.prisma.organization.create({
    data: {
      id: randomUUID(),
      name: 'Organization B',
    },
  });

  const userAPrisma = await ctx.prisma.user.create({
    data: {
      id: randomUUID(),
      orgId: orgA.id,
      name: 'Agent A',
      email: 'agent-a@test.com',
      role: 'agent',
    },
  });

  const userBPrisma = await ctx.prisma.user.create({
    data: {
      id: randomUUID(),
      orgId: orgB.id,
      name: 'Agent B',
      email: 'agent-b@test.com',
      role: 'agent',
    },
  });
  const userCPrisma = await ctx.prisma.user.create({
    data: {
      id: randomUUID(),
      orgId: orgA.id,
      name: 'Agent C',
      email: 'agent-c@test.com',
      role: 'agent',
    },
  });

  const ticketA1 = await ctx.prisma.ticket.create({
    data: {
      id: randomUUID(),
      orgId: orgA.id,
      subject: 'Ticket A1',
      status: 'open',
      priority: 'normal',
      requesterId: userAPrisma.id,
      assigneeId: userAPrisma.id,
    },
  });
  const ticketA2 = await ctx.prisma.ticket.create({
    data: {
      id: randomUUID(),
      orgId: orgA.id,
      subject: 'Ticket A2',
      status: 'open',
      priority: 'normal',
      requesterId: userAPrisma.id,
      assigneeId: userAPrisma.id,
    },
  });

  const ticketB1 = await ctx.prisma.ticket.create({
    data: {
      id: randomUUID(),
      orgId: orgB.id,
      subject: 'Ticket B1',
      status: 'open',
      priority: 'normal',
      requesterId: userBPrisma.id,
      assigneeId: userBPrisma.id,
    },
  });
  const ticketB2 = await ctx.prisma.ticket.create({
    data: {
      id: randomUUID(),
      orgId: orgB.id,
      subject: 'Ticket B2',
      status: 'open',
      priority: 'normal',
      requesterId: userBPrisma.id,
      assigneeId: userBPrisma.id,
    },
  });

  return {
    orgA,
    orgB,
    userA: {
      id: userAPrisma.id,
      orgId: userAPrisma.orgId,
      role: userAPrisma.role,
    },
    userB: {
      id: userBPrisma.id,
      orgId: userBPrisma.orgId,
      role: userBPrisma.role,
    },
    userC: {
      id: userCPrisma.id,
      orgId: userCPrisma.orgId,
      role: userCPrisma.role,
    },
    ticketsA: [ticketA1, ticketA2],
    ticketsB: [ticketB1, ticketB2],
  };
}

describe('GET /api/v1/tickets: tenant isolation', () => {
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

  it('returns only tickets from organization A', async () => {
    // arrange
    const { userA, ticketsA, ticketsB } = await seedTwoOrgs(ctx);
    // act
    const res = await request(ctx.app.getHttpServer())
      .get('/api/v1/tickets')
      .set('Authorization', `Bearer ${ctx.tokenFor(userA)}`)
      .expect(200);
    const returnedIds = res.body.data.map(
      (ticket: { id: string }) => ticket.id,
    );
    const expectedIds = ticketsA.map((ticket) => ticket.id);
    // assert
    expect(returnedIds).toHaveLength(ticketsA.length);
    expect(returnedIds).toEqual(expect.arrayContaining(expectedIds));
    for (const ticket of ticketsB) {
      expect(returnedIds).not.toContain(ticket.id);
    }
  });

  it('returns an empty list when filtering by an assignee from another organization', async () => {
    // arrange
    const { userA, userB } = await seedTwoOrgs(ctx);
    //act

    const res = await request(ctx.app.getHttpServer())
      .get(`/api/v1/tickets?assignee=${userB.id}`)
      .set('Authorization', `Bearer ${ctx.tokenFor(userA)}`)
      .expect(200);
    // assert
    expect(res.body.data).toEqual([]);
    expect(res.body.data).toHaveLength(0);

    expect(res.body.pageInfo.hasNextPage).toBe(false);
    expect(res.body.pageInfo.nextCursor).toBeNull();
  });

  it('rejects a cursor issued to another organization', async () => {
    //arrange
    const { userA, userB } = await seedTwoOrgs(ctx);
    const rescursor = await request(ctx.app.getHttpServer())
      .get('/api/v1/tickets?limit=1')
      .set('Authorization', `Bearer ${ctx.tokenFor(userA)}`)
      .expect(200);
    const cursor = rescursor.body.pageInfo.nextCursor;
    expect(rescursor.body.pageInfo.hasNextPage).toBe(true);
    expect(rescursor.body.pageInfo.nextCursor).toBeTruthy();
    //act
    await request(ctx.app.getHttpServer())
      .get(`/api/v1/tickets?limit=1&cursor=${cursor}`)
      .set('Authorization', `Bearer ${ctx.tokenFor(userA)}`)
      .expect(200);
    const res = await request(ctx.app.getHttpServer())
      .get(`/api/v1/tickets?limit=1&cursor=${cursor}`)
      .set('Authorization', `Bearer ${ctx.tokenFor(userB)}`)
      .expect(400);
    // assert
    expect(res.body.error.code).toBe('INVALID_CURSOR');
    expect(res.body.error.message).toBe(
      'The cursor is not valid for this query. Restart from the first page.',
    );
  });

  it('hides assignee details after the assignee moves to another organization', async () => {
    // arrange
    const { userA, userC, orgB } = await seedTwoOrgs(ctx);
    const before = await request(ctx.app.getHttpServer())
      .get(`/api/v1/tickets`)
      .set('Authorization', `Bearer ${ctx.tokenFor(userC)}`)
      .expect(200);
    expect(before.body.data[0].assignee.name).toBe('Agent A');
    expect(before.body.data[0].requester.name).toBe('Agent A');
    await ctx.prisma.user.update({
      where: {
        id: userA.id,
      },
      data: {
        orgId: orgB.id,
      },
    });
    // act
    const res = await request(ctx.app.getHttpServer())
      .get(`/api/v1/tickets`)
      .set('Authorization', `Bearer ${ctx.tokenFor(userC)}`)
      .expect(200);
    // assert
    expect(res.body.data).toHaveLength(2);
    for (const ticket of res.body.data) {
      expect(ticket.assignee).toBeNull();
      expect(ticket.requester).not.toBeNull();
      expect(ticket.requester.name).toBeNull();
    }
    const body = JSON.stringify(res.body);
    expect(body).not.toContain('Agent A');
    expect(res.body.pageInfo.hasNextPage).toBe(false);
    expect(res.body.pageInfo.nextCursor).toBeNull();
  });
});
