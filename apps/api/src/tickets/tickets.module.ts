import { Controller, Module } from "@nestjs/common";
import { TicketsController } from "./tickets.controller.js";
import { TicketsService } from "./tickets.service.js";
import { TicketsRepository } from "./tickets.repository.js";
import { TicketCursorCodec } from "./ticket-cursor.codec.js";
import { PrismaModule } from "../prisma/prisma.module.js";

@Module({
    imports: [PrismaModule],
    controllers: [TicketsController],
    providers: [TicketsService, TicketsRepository, TicketCursorCodec],
})
export class TicketsModule {}