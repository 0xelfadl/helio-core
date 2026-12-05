import { describe, expect, it } from 'vitest';
import { resolveAssignee, sortValueOf, toTicketListItem } from './tickets.service.js';
import type{ AuthPrincipal } from '../auth/auth.types.js';
import type { AssigneeFilter } from './list-tickets.query.js';
import type{ TicketListRow } from './tickets.repository.js'

function makeRow(overrides: Partial<TicketListRow> = {},): TicketListRow {
  return {
    id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    subject: 'ticket-1',
    status: 'open',
    priority: 'normal',
    requesterId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    requesterName: 'hamza',
    assigneeId: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
    assigneeName: 'imad',
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),

    ...overrides,
  };
}

const createdAt = new Date('2026-01-01T10:00:00.000Z');
const updatedAt = new Date('2026-02-01T10:00:00.000Z');
const assigneeId = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
const assigneeName = 'imad';

const principal:AuthPrincipal = {
      userId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      orgId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      role: 'agent',
    };

describe('resolveAssignee',()=>{
    it('returns any assignee condition when filter is null',()=>{
        const filter=null;
        const result = resolveAssignee(filter,principal);

        expect(result).toEqual({ kind: 'any' });
    });

    it('returns the principal user when filter is me', ()=>{
        const filter:AssigneeFilter= {
            kind: 'me',
        }
        const result= resolveAssignee(filter,principal);
        expect(result).toEqual({ kind: 'user', userId: principal.userId });
    });
    
    it('returns unassigned when filter is unassigned', ()=>{
        const filter:AssigneeFilter= {
            kind: 'unassigned',
        }
        const result= resolveAssignee(filter,principal);
        expect(result).toEqual({ kind: 'unassigned' });
    });

    it('returns the provided user when filter is user', ()=>{
        const filter:AssigneeFilter= {
            kind: 'user',
            userId: 'baaaaaab-baab-4aab-8aab-16aaaaaaaaab'
        }
        const result= resolveAssignee(filter,principal);
        expect(result).toEqual({kind: 'user', userId: filter.userId});
    });

});

describe('sortValueOf', () => {
    it('returns createdAt for createdAt_desc', ()=>{
       const row = makeRow({
          createdAt,
          updatedAt,
        });
        const result = sortValueOf(row, 'createdAt_desc');
        expect(result).toBe(createdAt);
    });
    it('returns createdAt for createdAt_asc',()=>{
       const row = makeRow({
          createdAt,
          updatedAt,
        });
        const result = sortValueOf(row, 'createdAt_asc');
        expect(result).toBe(createdAt);
    });
    it('return updatedAt for updatedAt_desc',()=>{
       const row = makeRow({
          createdAt,
          updatedAt,
       });
       const result = sortValueOf(row,'updatedAt_desc');
       expect(result).toBe(updatedAt);
    });
});

describe('toTicketListItem',()=>{
    it('returns an assignee object when the ticket is assigned',()=>{
        const row = makeRow({
            assigneeId,
            assigneeName,
        });
        const result = toTicketListItem(row);
        expect(result.assignee).toEqual({id: assigneeId, name: assigneeName});
    });
    it('returns null when assigneeId is null', ()=>{
         const row = makeRow({
            assigneeId: null,
         });
         const result = toTicketListItem(row);
         expect(result.assignee).toBe(null);
    });
    it('returns null when assigneeName is null', ()=>{
         const row = makeRow({
            assigneeName: null,
         });
         const result = toTicketListItem(row);
         expect(result.assignee).toBe(null);
    });
    it('returns ISO strings, with milliseconds', ()=>{
        const row = makeRow({
            createdAt: new Date('2026-01-01T10:00:00.123Z'),
            updatedAt: new Date('2026-01-01T00:00:00.000Z'),
        });
        const result = toTicketListItem(row);
        expect(result.createdAt).toBe('2026-01-01T10:00:00.123Z');
        expect(result.updatedAt).toBe('2026-01-01T00:00:00.000Z');
    });
});