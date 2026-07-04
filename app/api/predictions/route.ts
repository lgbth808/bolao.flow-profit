import { z } from "zod";
import { fail, ok, readJson } from "@/lib/api";
import { isPlayerPinValid } from "@/lib/player-pin";
import { recordPredictionAudit } from "@/lib/prediction-audit";
import { isPredictionLocked } from "@/lib/pool-rules";
import { prisma } from "@/lib/prisma";
import { getPoolScopeFromHeaders } from "@/lib/pool-scope";
import {
  sendPaymentPendingMessage,
  sendPredictionCreatedMessage,
  sendPredictionMilestoneMessage
} from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

const predictionSchema = z.object({
  playerId: z.string().min(1),
  gameId: z.string().min(1),
  pin: z.string().trim().min(4),
  brazilGoals: z.coerce.number().int().min(0).max(30),
  opponentGoals: z.coerce.number().int().min(0).max(30)
});

const predictionPlayerSelect = {
  id: true,
  name: true,
  whatsapp: true,
  pinHash: true,
  poolId: true,
  pool: {
    select: {
      name: true
    }
  }
} as const;

const predictionGameSelect = {
  id: true,
  poolId: true,
  opponent: true,
  opponentFlag: true,
  kickoffAt: true,
  status: true,
  pool: {
    select: {
      name: true
    }
  }
} as const;

export async function POST(request: Request) {
  try {
    const { databasePool, hostPool } = await getPoolScopeFromHeaders(
      request.headers
    );
    const input = predictionSchema.parse(await readJson(request));
    const [player, game] = await Promise.all([
      prisma.player.findUnique({
        where: { id: input.playerId },
        select: predictionPlayerSelect
      }),
      prisma.game.findUnique({
        where: { id: input.gameId },
        select: predictionGameSelect
      })
    ]);

    if (!databasePool) {
      return fail(`Bolão ${hostPool.poolName} não encontrado.`, 404);
    }

    if (databasePool.status === "FECHADA") {
      return fail(
        "Esta comunidade está temporariamente fechada pelo administrador.",
        403
      );
    }

    if (databasePool.status === "ARQUIVADA") {
      return fail(
        "Esta comunidade não está mais disponível.",
        404
      );
    }

    if (!player) {
      return fail("Jogador não encontrado.", 404);
    }

    if (!game || game.poolId !== databasePool.id) {
      return fail("Jogo não encontrado neste domínio.", 404);
    }

    if (!isPlayerPinValid(input.pin, player.pinHash)) {
      return fail("Senha de 4 números incorreta para este WhatsApp.", 401);
    }

    if (isPredictionLocked(game)) {
      return fail("Apostas fechadas para este jogo.", 409);
    }

    if (!player.poolId) {
      return fail("Escolha um bolão antes de salvar palpites.", 409);
    }

    if (player.poolId !== databasePool.id) {
      return fail(
        `Este WhatsApp não participa do bolão ${hostPool.poolName}.`,
        409
      );
    }

    if (!game.poolId || game.poolId !== player.poolId) {
      return fail(
        "Este WhatsApp participa de outro bolão e não pode palpitar neste jogo.",
        409
      );
    }

    // Regra central: o mesmo WhatsApp pode carregar varios palpites no mesmo
    // jogo. Cada POST cria uma nova aposta paga e aumenta o prêmio do bolão.
    const prediction = await prisma.prediction.create({
      data: {
        playerId: input.playerId,
        gameId: input.gameId,
        brazilGoals: input.brazilGoals,
        opponentGoals: input.opponentGoals
      }
    });

    await recordPredictionAudit({
      predictionId: prediction.id,
      player,
      game,
      action: "CRIADO",
      previous: null,
      next: {
        brazilGoals: prediction.brazilGoals,
        opponentGoals: prediction.opponentGoals
      }
    });

    const [whatsappResult, paymentPendingResult, milestoneResult] =
      await Promise.all([
        sendPredictionCreatedMessage(player, game, prediction),
        sendPaymentPendingMessage(player, game, prediction),
        sendPredictionMilestoneMessage(game.id)
      ]);

    return ok({
      prediction,
      whatsappWarning:
        whatsappResult.warning ??
        paymentPendingResult.warning ??
        milestoneResult.warning ??
        null
    });
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Erro ao salvar palpite.", 400);
  }
}
