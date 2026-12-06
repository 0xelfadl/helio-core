import { SortKey } from "./list-tickets.query.js";
import { TicketStatus, TicketPriority } from '@helio/shared'
import { PrismaService } from "../prisma/prisma.service.js";
import { CursorPosition } from "./ticket-cursor.js"
import { Prisma } from "../generated/prisma/client.js";
import { Injectable } from "@nestjs/common";

export type AssigneeCondition =
  | {kind: 'any'}
  | {kind: 'unassigned'}
  | {kind: 'user'; userId: string}

export interface TicketListCriteria {
    statuses: TicketStatus[];
    priorities: TicketPriority[] | null
    assignee: AssigneeCondition
    sort: SortKey
    after: CursorPosition | null
    take: number
}

export interface TicketListRow{
    id: string
    subject: string
    status: TicketStatus
    priority: TicketPriority
    requesterId: string
    requesterName: string | null
    assigneeId: string | null
    assigneeName: string | null
    createdAt: Date
    updatedAt: Date
}

const SORT: Record<
  SortKey,
  { orderBy: Prisma.Sql; after : (p:CursorPosition)=> Prisma.Sql}
> = {
    createdAt_desc: {
        orderBy: Prisma.sql`ORDER BY t.created_at DESC, t.id DESC`,
        after: (p)=> Prisma.sql`AND (t.created_at, t.id)< (${p.sortValue}::timestamptz, ${p.id}::uuid)`,
    },
    createdAt_asc: {
        orderBy: Prisma.sql`ORDER BY t.created_at ASC, t.id ASC`,
        after: (p)=> Prisma.sql`AND (t.created_at,t.id)> (${p.sortValue}::timestamptz, ${p.id}::uuid)`,
    },
    updatedAt_desc: {
        orderBy: Prisma.sql`ORDER BY t.updated_at DESC, t.id DESC`,
        after: (p)=> Prisma.sql`AND (t.updated_at,t.id)< (${p.sortValue}::timestamptz, ${p.id}::uuid)`,
    },
}

function assigneeFilter(assignee: AssigneeCondition): Prisma.Sql{
   switch(assignee.kind){
     case 'any':
        return Prisma.empty;
     case 'unassigned':
        return Prisma.sql`AND t.assignee_id IS NULL`;
     case 'user':
        return Prisma.sql`AND t.assignee_id = ${assignee.userId}::uuid`;
    default:
        const unhandled: never = assignee;
        throw new Error(`Unhandled assignee condition: ${JSON.stringify(unhandled)}`);
   }
}

export function buildTicketListQuery(orgId: string , criteria: TicketListCriteria): Prisma.Sql{
     const sort = SORT[criteria.sort];

     const priorityFilter = criteria.priorities ? Prisma.sql`AND t.priority = ANY(${criteria.priorities}::ticket_priority[])` : Prisma.empty;

     const keyset = criteria.after ? sort.after(criteria.after) : Prisma.empty;

     return Prisma.sql`
       SELECT t.id, t.subject, t.status, t.priority,
       t.created_at AS "createdAt",
       t.updated_at AS "updatedAt",
       t.requester_id AS "requesterId",
       r.name AS "requesterName",
       t.assignee_id AS "assigneeId",
       a.name AS "assigneeName"
       FROM tickets t 
       LEFT JOIN users r ON r.id = t.requester_id AND r.org_id = t.org_id
       LEFT JOIN users a ON a.id = t.assignee_id AND a.org_id = t.org_id
       WHERE t.org_id = ${orgId}::uuid
           AND t.status = ANY(${criteria.statuses}::ticket_status[])
           ${priorityFilter}
           ${assigneeFilter(criteria.assignee)}
           ${keyset}
        ${sort.orderBy}
        LIMIT ${criteria.take}
     `;
}

@Injectable()
export class TicketsRepository{
    constructor(private readonly prisma: PrismaService) {}

    list(orgId: string, criteria: TicketListCriteria): Promise<TicketListRow[]> {
         return this.prisma.$queryRaw<TicketListRow[]>(buildTicketListQuery(orgId, criteria));
    }
}