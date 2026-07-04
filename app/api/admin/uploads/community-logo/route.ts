import { randomUUID } from "crypto";

import { fail, ok } from "@/lib/api";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const BUCKET = "community-logos";
const MAX_SIZE = 5 * 1024 * 1024;
const allowedTypes = new Set(["image/png", "image/jpeg", "image/webp"]);

function extensionFor(type: string) {
  if (type === "image/png") return "png";
  if (type === "image/jpeg") return "jpg";
  if (type === "image/webp") return "webp";
  return "bin";
}

export async function POST(request: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
      return fail("Supabase Storage não configurado.", 500);
    }

    const formData = await request.formData();
    const poolId = String(formData.get("poolId") ?? "").trim();
    const file = formData.get("file");

    if (!poolId) return fail("Comunidade não informada.", 400);
    if (!(file instanceof File)) return fail("Arquivo não enviado.", 400);
    if (!allowedTypes.has(file.type)) return fail("Formato inválido. Use PNG, JPG ou WEBP.", 400);
    if (file.size > MAX_SIZE) return fail("Logo acima de 5 MB.", 400);

    const path = `${poolId}/${Date.now()}-${randomUUID()}.${extensionFor(file.type)}`;

    const upload = await fetch(`${supabaseUrl}/storage/v1/object/${BUCKET}/${path}`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${serviceRoleKey}`,
        "Content-Type": file.type,
        "x-upsert": "true"
      },
      body: await file.arrayBuffer()
    });

    if (!upload.ok) {
      return fail(`Erro no upload da logo: ${await upload.text()}`, 500);
    }

    const logoUrl = `${supabaseUrl}/storage/v1/object/public/${BUCKET}/${path}`;

    const pool = await prisma.pool.update({
      where: { id: poolId },
      data: { logoUrl }
    });

    return ok({ path, logoUrl, pool });
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Erro ao enviar logo.", 500);
  }
}
