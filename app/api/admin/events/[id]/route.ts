import { z } from "zod";

import { fail, ok } from "@/lib/api";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const updateEventSchema = z.object({
  name: z.string().optional(),
  description: z.string().optional(),
  logoUrl: z.string().optional(),
  category: z.string().optional(),
  type: z.string().optional(),
  startsAt: z.string().optional(),
  endsAt: z.string().optional(),
  status: z.string().optional(),
  apiProvider: z.string().optional(),
  apiLeagueId: z.string().optional(),
  apiSeason: z.string().optional()
});

const clean = (value?: string) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

export async function PUT(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const input = updateEventSchema.parse(await request.json());

    const event = await prisma.event.update({
      where: { id: params.id },
      data: {
        name: clean(input.name) ?? undefined,
        description: clean(input.description),
        logoUrl: clean(input.logoUrl),
        category: clean(input.category)?.toUpperCase() ?? undefined,
        type: clean(input.type),
        startsAt: clean(input.startsAt) ? new Date(input.startsAt as string) : null,
        endsAt: clean(input.endsAt) ? new Date(input.endsAt as string) : null,
        status: clean(input.status)?.toUpperCase() ?? undefined
      }
    });

    return ok({ event });
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Erro ao atualizar evento.", 400);
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: { id: string } }
) {
  try {
    await prisma.event.delete({
      where: { id: params.id }
    });

    return ok({ deleted: true });
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Erro ao excluir evento.", 400);
  }
}
