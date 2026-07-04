import { z } from "zod";
import { fail, ok, readJson } from "@/lib/api";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const poolUpdateSchema = z.object({
  name: z.string().trim().min(2).optional(),
  logoUrl: z.string().trim().optional(),
  status: z.string().trim().optional(),
  pixKey: z.string().trim().optional(),
  pixOwner: z.string().trim().optional()
});

export async function PUT(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const input = poolUpdateSchema.parse(await readJson(request));
    const pool = await prisma.pool.update({
      where: { id: params.id },
      data: {
        name: input.name,
        logoUrl: input.logoUrl || null,
        status: input.status?.toUpperCase(),
        pixKey: input.pixKey ?? "",
        pixOwner: input.pixOwner ?? ""
      }
    });

    return ok({ pool });
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Erro ao editar comunidade.", 400);
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: { id: string } }
) {
  try {
    await prisma.$transaction([
      prisma.game.deleteMany({
        where: { poolId: params.id }
      }),
      prisma.pool.delete({
        where: { id: params.id }
      })
    ]);

    return ok({ deleted: true });
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Erro ao excluir comunidade.", 400);
  }
}
