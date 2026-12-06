export const TICKET_STATUSES = ['open', 'pending', 'solved', 'closed'] as const;
export const TICKET_PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

export const SORT_PARAMS = ['-createdAt', 'createdAt', '-updatedAt'] as const;
export type SortParam = (typeof SORT_PARAMS)[number];

export const DEFAULT_LIMIT = 25;
export const MAX_LIMIT = 100;

export interface PageInfo {
  nextCursor: string | null;
  hasNextPage: boolean;
}

export interface TicketListItem {
  id: string;
  subject: string;
  status: TicketStatus;
  priority: TicketPriority;
  requester: { id: string; name: string | null };
  assignee: { id: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface ListTicketsResponse {
  data: TicketListItem[];
  pageInfo: PageInfo;
}