import { Controller, Get, Query } from "@nestjs/common";
import { ListTicketsResponse } from "@helio/shared";
import type { AuthPrincipal } from "../auth/auth.types.js";
import type { ListTicketsQuery} from "./list-tickets.query.js";
import { TicketsService } from './tickets.service.js';
import { CurrentPrincipal } from "../auth/current-principal.decorator.js";
import { ListTicketsQueryPipe } from "./list-tickets-query.pipe.js"


@Controller('tickets')
export class TicketsController {
    constructor(private readonly tickets: TicketsService){}
    @Get()
    list(
        @CurrentPrincipal() principal: AuthPrincipal,
        @Query(ListTicketsQueryPipe) query: ListTicketsQuery,
    ):Promise<ListTicketsResponse>{
        return this.tickets.list(principal, query);
    }
}