import { z } from "zod";
import { fail, ok, readJson } from "@/lib/api";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const poolSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome da bet."),
  logoUrl: z.string().trim().optional(),
  status: z.string().trim().optional(),
  pixKey: z.string().trim().optional(),
  pixOwner: z.string().trim().optional()
});

export async function POST(request: Request) {
  try {
    const input = poolSchema.parse(await readJson(request));
    const pool = await prisma.pool.create({
      data: {
        name: input.name,
        logoUrl: input.logoUrl || null,
        status: input.status?.toUpperCase() || "ABERTO",
        pixKey: input.pixKey || "",
        pixOwner: input.pixOwner || ""
      }
    });

    return ok({ pool }, 201);
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Erro ao cadastrar comunidade.", 400);
  }
}
