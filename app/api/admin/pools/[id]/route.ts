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

    const data: Record<string, string | null> = {};

    if ("name" in input) data.name = input.name ?? "";
    if ("logoUrl" in input) data.logoUrl = input.logoUrl || null;
    if ("status" in input) data.status = input.status?.toUpperCase() ?? "ABERTO";
    if ("pixKey" in input) data.pixKey = input.pixKey ?? "";
    if ("pixOwner" in input) data.pixOwner = input.pixOwner ?? "";

    const pool = await prisma.pool.update({
      where: { id: params.id },
      data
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
    await prisma.pool.update({
      where: { id: params.id },
      data: { status: "ARQUIVADO" }
    });

    return ok({ archived: true });
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Erro ao arquivar comunidade.", 400);
  }
}
