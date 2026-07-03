import { z } from "zod";

import { fail, ok } from "@/lib/api";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const eventSchema = z.object({
  poolId: z.string().min(1, "Selecione uma comunidade."),
  name: z.string().min(2, "Informe o nome do evento."),
  description: z.string().optional(),
  category: z.string().default("ESPORTE"),
  startsAt: z.string().optional(),
  endsAt: z.string().optional(),
  status: z.string().default("ATIVO")
});

export async function GET() {
  try {
    const events = await prisma.event.findMany({
      include: { pool: true },
      orderBy: [{ createdAt: "desc" }]
    });

    return ok({ events });
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Erro ao carregar eventos.", 500);
  }
}

export async function POST(request: Request) {
  try {
    const input = eventSchema.parse(await request.json());

    const event = await prisma.event.create({
      data: {
        poolId: input.poolId,
        name: input.name.trim(),
        description: input.description?.trim() || null,
        category: input.category.trim().toUpperCase(),
        startsAt: input.startsAt ? new Date(input.startsAt) : null,
        endsAt: input.endsAt ? new Date(input.endsAt) : null,
        status: input.status.trim().toUpperCase()
      }
    });

    return ok({ event });
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Erro ao salvar evento.", 400);
  }
}
