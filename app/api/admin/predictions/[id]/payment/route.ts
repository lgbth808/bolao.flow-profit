import { z } from "zod";
import { fail, ok, readJson } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { sendPredictionPaidMessage } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

const paymentSchema = z.object({
  paid: z.boolean()
});

const paymentPlayerSelect = {
  id: true,
  name: true,
  whatsapp: true,
  poolId: true,
  pool: {
    select: {
      name: true,
      status: true
    }
  }
} as const;

const paymentGameSelect = {
  id: true,
  poolId: true,
  opponent: true,
  opponentFlag: true,
  kickoffAt: true,
  pool: {
    select: {
      name: true,
      status: true
    }
  }
} as const;

const paymentPredictionSelect = {
  id: true,
  brazilGoals: true,
  opponentGoals: true,
  paidAt: true,
  player: {
    select: paymentPlayerSelect
  },
  game: {
    select: paymentGameSelect
  }
} as const;

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const input = paymentSchema.parse(await readJson(request));
    const current = await prisma.prediction.findUnique({
      where: { id: params.id },
      select: paymentPredictionSelect
    });

    if (!current) {
      return fail("Palpite não encontrado.", 404);
    }
    if (input.paid && current.game.pool?.status === "FECHADO") {
      return fail(
        "Esta comunidade está temporariamente fechada pelo administrador.",
        403
      );
    }

    if (input.paid && current.game.pool?.status === "ARQUIVADA") {
      return fail(
        "Esta comunidade não está mais disponível.",
        404
      );
    }

    const prediction = await prisma.prediction.update({
      where: { id: params.id },
      data: {
        paidAt: input.paid ? new Date() : null
      },
      select: paymentPredictionSelect
    });

    const whatsappResult =
      input.paid && !current.paidAt
        ? await sendPredictionPaidMessage(
            prediction.player,
            prediction.game,
            prediction
          )
        : null;

    return ok({
      prediction,
      whatsappWarning: whatsappResult?.warning ?? null
    });
  } catch (error) {
    return fail(
      error instanceof Error ? error.message : "Erro ao atualizar pagamento.",
      400
    );
  }
}
