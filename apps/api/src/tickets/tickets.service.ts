import { Injectable, Logger } from '@nestjs/common';
import type { ListTicketsResponse, TicketListItem } from '@helio/shared';
import type { AuthPrincipal } from '../auth/auth.types.js';
import { buildPage } from '../common/pagination/build-page.js';
import type {
  AssigneeFilter,
  ListTicketsQuery,
  SortKey,
} from './list-tickets.query.js';
import { TicketCursorCodec } from './ticket-cursor.codec.js';
import type { CursorContext } from './ticket-cursor.js';
import {
  AssigneeCondition,
  TicketListRow,
  TicketsRepository,
} from './tickets.repository.js';

export function resolveAssignee(
  filter: AssigneeFilter | null,
  principal: AuthPrincipal,
): AssigneeCondition {
  if (filter === null) return { kind: 'any' };
  switch (filter.kind) {
    case 'me':
      return { kind: 'user', userId: principal.userId };
    case 'unassigned':
      return { kind: 'unassigned' };
    case 'user':
      return { kind: 'user', userId: filter.userId };
    default: {
      const unhandled: never = filter;
      throw new Error(
        `Unhandled assignee filter: ${JSON.stringify(unhandled)}`,
      );
    }
  }
}

export function sortValueOf(row: TicketListRow, sort: SortKey): Date {
  switch (sort) {
    case 'createdAt_desc':
    case 'createdAt_asc':
      return row.createdAt;
    case 'updatedAt_desc':
      return row.updatedAt;
    default: {
      const unhandled: never = sort;
      throw new Error(`Unhandled sort: ${String(unhandled)}`);
    }
  }
}

export function toTicketListItem(row: TicketListRow): TicketListItem {
  return {
    id: row.id,
    subject: row.subject,
    status: row.status,
    priority: row.priority,
    requester: { id: row.requesterId, name: row.requesterName },
    assignee:
      row.assigneeId !== null && row.assigneeName !== null
        ? { id: row.assigneeId, name: row.assigneeName }
        : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
@Injectable()
export class TicketsService {
  private readonly logger = new Logger(TicketsService.name);

  constructor(
    private readonly repository: TicketsRepository,
    private readonly cursors: TicketCursorCodec,
  ) {}

  async list(
    principal: AuthPrincipal,
    query: ListTicketsQuery,
  ): Promise<ListTicketsResponse> {
    const startedAt = performance.now();

    const context: CursorContext = {
      orgId: principal.orgId,
      sort: query.sort,
      filters: {
        statuses: query.statuses,
        priorities: query.priorities,
        assignee: query.assignee,
      },
    };
    const after = query.cursor
      ? this.cursors.decode(query.cursor, context)
      : null;

    const rows = await this.repository.list(principal.orgId, {
      statuses: query.statuses,
      priorities: query.priorities,
      assignee: resolveAssignee(query.assignee, principal),
      sort: query.sort,
      after,
      take: query.limit + 1,
    });

    const page = buildPage(rows, query.limit, (row) =>
      this.cursors.encoded(
        { sortValue: sortValueOf(row, query.sort), id: row.id },
        context,
      ),
    );

    this.logger.log({
      event: 'tickets.list',
      orgId: principal.orgId,
      filters: {
        statuses: query.statuses,
        priorities: query.priorities,
        assignee: query.assignee?.kind ?? 'any',
      },
      sort: query.sort,
      limit: query.limit,
      hasCursor: query.cursor !== null,
      rowCount: page.items.length,
      durationMs: Math.round(performance.now() - startedAt),
    });

    return { data: page.items.map(toTicketListItem), pageInfo: page.pageInfo };
  }
}
