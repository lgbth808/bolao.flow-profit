import { z } from "zod";

import { fail, ok } from "@/lib/api";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const communitySchema = z.object({
  poolId: z.string().min(1),
  enabled: z.boolean().default(false),
  financialOwnerName: z.string().optional(),
  pixKey: z.string().optional(),
  defaultEntryFee: z.string().optional(),
  defaultPrizeRule: z.string().optional()
});

const eventSchema = z.object({
  name: z.string().min(2, "Informe o nome do evento."),
  description: z.string().optional(),
  logoUrl: z.string().optional(),
  category: z.string().default("ESPORTE"),
  type: z.string().optional(),
  startsAt: z.string().optional(),
  endsAt: z.string().optional(),
  status: z.string().default("ATIVO"),
  apiProvider: z.string().optional(),
  apiLeagueId: z.string().optional(),
  apiSeason: z.string().optional(),
  defaultPrizeRule: z.string().optional(),
  communities: z.array(communitySchema).default([])
});

function decimalFromText(value?: string) {
  const normalized = value?.trim().replace(/\./g, "").replace(",", ".");
  if (!normalized) return null;
  return Number.isFinite(Number(normalized)) ? normalized : null;
}

export async function GET() {
  try {
    const events = await prisma.event.findMany({
      include: {
        eventCommunities: {
          include: { pool: true },
          orderBy: { createdAt: "asc" }
        }
      },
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
    const enabledCommunities = input.communities.filter((community) => community.enabled);

    const event = await prisma.event.create({
      data: {
        name: input.name.trim(),
        description: input.description?.trim() || null,
        logoUrl: input.logoUrl?.trim() || null,
        category: input.category.trim().toUpperCase(),
        type: input.type?.trim() || null,
        startsAt: input.startsAt ? new Date(input.startsAt) : null,
        endsAt: input.endsAt ? new Date(input.endsAt) : null,
        status: input.status.trim().toUpperCase(),
        eventCommunities: {
          create: enabledCommunities.map((community) => ({
            poolId: community.poolId,
            financialOwnerName: community.financialOwnerName?.trim() || null,
            pixKey: community.pixKey?.trim() || null,
            defaultEntryFee: decimalFromText(community.defaultEntryFee),
            defaultPrizeRule:
              community.defaultPrizeRule?.trim() ||
              input.defaultPrizeRule?.trim() ||
              null,
            status: "ATIVO"
          }))
        }
      },
      include: {
        eventCommunities: {
          include: { pool: true }
        }
      }
    });

    return ok({ event });
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Erro ao salvar evento.", 400);
  }
}
