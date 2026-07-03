import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { getSetting, setSetting } from "./settings";
import { formatBrasiliaDateTime } from "./datetime";
import { normalizeWhatsapp } from "./phone";
import { parseFinalizedWinners } from "./prize";
import {
  getSiteUrlForPoolName,
  getWhatsappBrandForPoolName
} from "./pool-host";

export const WHATSAPP_CONFIG_SETTING = "whatsappEvolutionConfig";
export const WHATSAPP_NOTIFICATION_RULES_SETTING = "whatsappNotificationRules";
const WHATSAPP_NOTIFICATION_LOG_PREFIX = "whatsappNotification:";

export type WhatsappConfig = {
  baseUrl: string;
  instanceName: string;
  apiKey: string;
  siteUrl: string;
  testNumber: string;
  testMessage: string;
};

type WhatsappSendResult = {
  sent: boolean;
  skipped: boolean;
  warning?: string;
};

type WhatsappPlayer = {
  id: string;
  name: string;
  whatsapp: string;
  poolId?: string | null;
  pool?: {
    name?: string | null;
  } | null;
};

type WhatsappGame = {
  id: string;
  opponent: string;
  opponentFlag?: string | null;
  kickoffAt?: Date | string;
  poolId?: string | null;
  pool?: {
    name?: string | null;
  } | null;
  newGameWhatsappSentAt?: Date | string | null;
};

type WhatsappPrediction = {
  id?: string;
  brazilGoals: number;
  opponentGoals: number;
};

export type WhatsappNotificationRuleKey =
  | "predictionCreated"
  | "predictionUpdated"
  | "predictionDeleted"
  | "predictionAdminDeleted"
  | "paymentPending"
  | "predictionPaid"
  | "individualPrize"
  | "newParticipant"
  | "newGame"
  | "newPool"
  | "testMessage"
  | "adminPlayerCreated"
  | "predictionsUnlocked"
  | "resultPublished"
  | "winnersPublished"
  | "predictionMilestone"
  | "reminder6h"
  | "reminder1h";

export type WhatsappNotificationRule = {
  enabled: boolean;
  template: string;
};

export type WhatsappNotificationRuleView = WhatsappNotificationRule & {
  key: WhatsappNotificationRuleKey;
  label: string;
  trigger: string;
  implemented: boolean;
  placeholders: string[];
};

type TemplateContext = Partial<
  Record<
    | "playerName"
    | "adminName"
    | "opponent"
    | "opponentFlag"
    | "gameLabel"
    | "kickoffAt"
    | "siteUrl"
    | "instanceName"
    | "brandName"
    | "testMessage"
    | "poolName"
    | "scoreLabel"
    | "winnersLabel"
    | "milestone"
    | "closingWindow",
    string
  >
>;

const TEMPLATE_PLACEHOLDERS = [
  "playerName",
  "adminName",
  "opponent",
  "opponentFlag",
  "gameLabel",
  "kickoffAt",
  "siteUrl",
  "instanceName",
  "brandName",
  "testMessage",
  "poolName",
  "scoreLabel",
  "winnersLabel",
  "milestone",
  "closingWindow"
];

const WHATSAPP_RULE_DEFINITIONS: Array<{
  key: WhatsappNotificationRuleKey;
  label: string;
  trigger: string;
  implemented: boolean;
  enabled: boolean;
  template: string;
}> = [
  {
    key: "predictionCreated",
    label: "Palpite cadastrado",
    trigger: "Jogador salva um novo palpite",
    implemented: true,
    enabled: true,
    template: `Olá, {playerName}!

Seu palpite foi registrado com sucesso.

Jogo:
{gameLabel}

{siteUrl}
`
  },
  {
    key: "predictionUpdated",
    label: "Palpite atualizado",
    trigger: "Jogador edita um palpite",
    implemented: true,
    enabled: true,
    template: `Olá, {playerName}!

Seu palpite foi atualizado com sucesso.

Jogo:
{gameLabel}

{siteUrl}
`
  },
  {
    key: "predictionDeleted",
    label: "Palpite excluído pelo jogador",
    trigger: "Jogador exclui um palpite",
    implemented: true,
    enabled: true,
    template: `Olá, {playerName}!

Seu palpite foi excluído.

Jogo:
{gameLabel}

Você pode fazer um novo palpite até o fechamento das apostas.

{siteUrl}`
  },
  {
    key: "predictionAdminDeleted",
    label: "Palpite excluído pelo admin",
    trigger: "Admin exclui um palpite",
    implemented: true,
    enabled: true,
    template: `Olá, {playerName}!

Um palpite seu foi excluído pelo admin do bolão.

Jogo:
{gameLabel}

{siteUrl}`
  },
  {
    key: "paymentPending",
    label: "Pagamento pendente",
    trigger: "Jogador registra um palpite ainda sem baixa de pagamento",
    implemented: true,
    enabled: true,
    template: `Olá, {playerName}!

Seu palpite foi registrado e aguarda confirmação de pagamento.

Jogo:
{gameLabel}

{siteUrl}`
  },
  {
    key: "predictionPaid",
    label: "Pagamento confirmado",
    trigger: "Admin dá baixa no pagamento",
    implemented: true,
    enabled: true,
    template: `Olá, {playerName}!

Pagamento confirmado pelo admin. Seu palpite está registrado.

Jogo:
{gameLabel}

{siteUrl}
`
  },
  {
    key: "individualPrize",
    label: "Premiação individual",
    trigger: "Resultado finalizado e jogador está entre os ganhadores",
    implemented: true,
    enabled: true,
    template: `Olá, {playerName}!

Você está entre os ganhadores deste jogo.

Jogo:
{gameLabel}

Resultado oficial:
{scoreLabel}

{siteUrl}`
  },
  {
    key: "newParticipant",
    label: "Novo participante",
    trigger: "Admin cadastra um palpiteiro no bolão",
    implemented: true,
    enabled: true,
    template: `{playerName} entrou no bolão {poolName}.

{siteUrl}`
  },
  {
    key: "newGame",
    label: "Novo jogo cadastrado",
    trigger: "Admin cadastra um jogo no bolão",
    implemented: true,
    enabled: true,
    template: `Olá, {playerName}!

Admin do bolão cadastrou um novo jogo.

Jogo:
{gameLabel}

Data e hora:
{kickoffAt}

Faça seu palpite até o fechamento das apostas.

{siteUrl}
`
  },
  {
    key: "newPool",
    label: "Novo bolão disponível",
    trigger: "Planejado: admin cadastra um bolão",
    implemented: false,
    enabled: false,
    template: `Planejado: avisar quando um novo bolão estiver disponível.

{siteUrl}`
  },
  {
    key: "testMessage",
    label: "Mensagem de teste",
    trigger: "Admin clica em Testar envio",
    implemented: true,
    enabled: true,
    template: `Teste do WhatsApp: {testMessage}

{siteUrl}`
  },
  {
    key: "adminPlayerCreated",
    label: "Apresentação do WhatsApp oficial",
    trigger: "Admin cadastra um palpiteiro",
    implemented: true,
    enabled: true,
    template: `Olá, {playerName}!

Seu acesso foi cadastrado pelo admin do bolão.

Entre com este WhatsApp e crie sua senha de 4 números no primeiro acesso.

{siteUrl}`
  },
  {
    key: "predictionsUnlocked",
    label: "Palpites liberados 10 minutos antes",
    trigger: "Planejado: apostas fecham e palpites ficam visíveis",
    implemented: false,
    enabled: false,
    template: `Planejado: avisar quando os palpites forem liberados para {gameLabel}.

{siteUrl}`
  },
  {
    key: "resultPublished",
    label: "Resultado publicado",
    trigger: "Placar oficial é salvo/publicado",
    implemented: true,
    enabled: true,
    template: `Resultado publicado.

Jogo:
{gameLabel}

Resultado oficial:
{scoreLabel}

{siteUrl}`
  },
  {
    key: "winnersPublished",
    label: "Ganhadores",
    trigger: "Resultado finalizado e ganhadores calculados",
    implemented: true,
    enabled: true,
    template: `Ganhadores definidos.

Jogo:
{gameLabel}

Resultado oficial:
{scoreLabel}

{winnersLabel}

{siteUrl}`
  },
  {
    key: "predictionMilestone",
    label: "Marco de palpites",
    trigger: "Total de palpites do jogo chega a 11, 22, 33...",
    implemented: true,
    enabled: true,
    template: `O bolão chegou a {milestone} palpites carregados.

Jogo:
{gameLabel}

{siteUrl}`
  },
  {
    key: "reminder6h",
    label: "Lembrete 6h antes do fechamento",
    trigger: "Cron/sync encontra palpiteiro do bolão sem palpite no jogo",
    implemented: true,
    enabled: true,
    template: `Olá, {playerName}!

Faltam {closingWindow} para fechar os palpites.

Jogo:
{gameLabel}

{siteUrl}`
  },
  {
    key: "reminder1h",
    label: "Lembrete 1h antes do fechamento",
    trigger: "Cron/sync encontra palpiteiro do bolão sem palpite no jogo",
    implemented: true,
    enabled: true,
    template: `Olá, {playerName}!

Faltam {closingWindow} para fechar os palpites.

Jogo:
{gameLabel}

{siteUrl}`
  }
];

function emptyWhatsappConfig(): WhatsappConfig {
  return {
    baseUrl: "",
    instanceName: "",
    apiKey: "",
    siteUrl: "",
    testNumber: "",
    testMessage: ""
  };
}

function mergeConfig(input: Partial<WhatsappConfig>): WhatsappConfig {
  return {
    ...emptyWhatsappConfig(),
    ...input,
    baseUrl: input.baseUrl?.trim().replace(/\/+$/, "") ?? "",
    instanceName: input.instanceName?.trim() ?? "",
    apiKey: input.apiKey?.trim() ?? "",
    siteUrl: input.siteUrl?.trim() ?? "",
    testNumber: input.testNumber?.trim() ?? "",
    testMessage: input.testMessage?.trim() ?? ""
  };
}

export async function saveWhatsappConfig(config: Partial<WhatsappConfig>) {
  const normalized = mergeConfig(config);

  await setSetting(WHATSAPP_CONFIG_SETTING, JSON.stringify(normalized));

  return normalized;
}

export async function getWhatsappConfig(): Promise<WhatsappConfig> {
  const raw = await getSetting(WHATSAPP_CONFIG_SETTING);

  if (!raw) {
    return emptyWhatsappConfig();
  }

  try {
    return mergeConfig(JSON.parse(raw) as Partial<WhatsappConfig>);
  } catch {
    return emptyWhatsappConfig();
  }
}

function defaultWhatsappRules() {
  return Object.fromEntries(
    WHATSAPP_RULE_DEFINITIONS.map((definition) => [
      definition.key,
      {
        enabled: definition.enabled,
        template: definition.template
      }
    ])
  ) as Record<WhatsappNotificationRuleKey, WhatsappNotificationRule>;
}

function mergeWhatsappRules(
  input: Partial<Record<WhatsappNotificationRuleKey, Partial<WhatsappNotificationRule>>>
) {
  const defaults = defaultWhatsappRules();

  return Object.fromEntries(
    WHATSAPP_RULE_DEFINITIONS.map((definition) => {
      const current = input[definition.key];
      const enabled =
        typeof current?.enabled === "boolean"
          ? current.enabled
          : defaults[definition.key].enabled;
      const template =
        typeof current?.template === "string" && current.template.trim()
          ? current.template.trim()
          : defaults[definition.key].template;

      return [
        definition.key,
        {
          enabled: definition.implemented ? enabled : false,
          template
        }
      ];
    })
  ) as Record<WhatsappNotificationRuleKey, WhatsappNotificationRule>;
}

export async function getWhatsappNotificationRules() {
  const raw = await getSetting(WHATSAPP_NOTIFICATION_RULES_SETTING);

  if (!raw) {
    return defaultWhatsappRules();
  }

  try {
    return mergeWhatsappRules(
      JSON.parse(raw) as Partial<
        Record<WhatsappNotificationRuleKey, Partial<WhatsappNotificationRule>>
      >
    );
  } catch {
    return defaultWhatsappRules();
  }
}

export async function saveWhatsappNotificationRules(
  input: Partial<Record<WhatsappNotificationRuleKey, Partial<WhatsappNotificationRule>>>
) {
  const current = await getWhatsappNotificationRules();
  const merged = mergeWhatsappRules({
    ...current,
    ...input
  });

  await setSetting(WHATSAPP_NOTIFICATION_RULES_SETTING, JSON.stringify(merged));

  return merged;
}

export function publicWhatsappNotificationRules(
  rules: Record<WhatsappNotificationRuleKey, WhatsappNotificationRule>
): WhatsappNotificationRuleView[] {
  return WHATSAPP_RULE_DEFINITIONS.map((definition) => ({
    key: definition.key,
    label: definition.label,
    trigger: definition.trigger,
    implemented: definition.implemented,
    placeholders: TEMPLATE_PLACEHOLDERS,
    enabled: rules[definition.key]?.enabled ?? definition.enabled,
    template: rules[definition.key]?.template ?? definition.template
  }));
}

export function formatWhatsappNumber(phone: string) {
  try {
    return normalizeWhatsapp(phone);
  } catch {
    return null;
  }
}

function hasSendConfig(config: WhatsappConfig) {
  return Boolean(
    config.baseUrl && config.instanceName && config.apiKey && config.siteUrl
  );
}

function messageUrl(config: WhatsappConfig) {
  return `${config.baseUrl}/message/sendText/${config.instanceName}`;
}

export async function sendWhatsappMessage(
  phone: string,
  message: string
): Promise<WhatsappSendResult> {
  const config = await getWhatsappConfig();

  if (!hasSendConfig(config)) {
    return { sent: false, skipped: true };
  }

  const number = formatWhatsappNumber(phone);

  if (!number) {
    return { sent: false, skipped: true };
  }

  try {
    // Em produção, o envio de WhatsApp deve passar por backend ou serverless
    // function para proteger a API Key.
    const response = await fetch(messageUrl(config), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: config.apiKey
      },
      body: JSON.stringify({
        number,
        text: message
      }),
      cache: "no-store"
    });

    if (!response.ok) {
      return {
        sent: false,
        skipped: false,
        warning: `Ação salva, mas não foi possível enviar WhatsApp. HTTP ${response.status}.`
      };
    }

    return { sent: true, skipped: false };
  } catch (error) {
    return {
      sent: false,
      skipped: false,
      warning:
        error instanceof Error
          ? `Ação salva, mas não foi possível enviar WhatsApp. ${error.message}`
          : "Ação salva, mas não foi possível enviar WhatsApp."
    };
  }
}

function formatKickoff(value: Date | string | undefined) {
  if (!value) {
    return "Data a confirmar";
  }

  return formatBrasiliaDateTime(value);
}

function gameLabel(game: WhatsappGame) {
  const opponent = [game.opponentFlag, game.opponent]
    .filter(Boolean)
    .join(" ")
    .trim();

  return `🇧🇷 Brasil x ${opponent}`;
}

function firstWarning(results: WhatsappSendResult[]) {
  return results.find((result) => result.warning)?.warning;
}

function summarizeResults(results: WhatsappSendResult[]) {
  return {
    sent: results.some((result) => result.sent),
    skipped: results.every((result) => result.skipped),
    warning: firstWarning(results)
  } as WhatsappSendResult;
}

async function claimWhatsappNotification(dedupeKey: string) {
  try {
    await prisma.appSetting.create({
      data: {
        key: `${WHATSAPP_NOTIFICATION_LOG_PREFIX}${dedupeKey}`,
        value: new Date().toISOString()
      }
    });

    return true;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return false;
    }

    throw error;
  }
}

function templateContext(
  config: WhatsappConfig,
  player?: WhatsappPlayer,
  game?: WhatsappGame,
  extra?: TemplateContext
): TemplateContext {
  const poolName = extra?.poolName ?? player?.pool?.name ?? game?.pool?.name ?? "";

  return {
    brandName: getWhatsappBrandForPoolName(poolName),
    adminName: "Admin do bolão",
    instanceName: config.instanceName,
    siteUrl: getSiteUrlForPoolName(poolName),
    playerName: player?.name ?? "",
    poolName,
    opponent: game?.opponent ?? "",
    opponentFlag: game?.opponentFlag ?? "",
    gameLabel: game ? gameLabel(game) : "",
    kickoffAt: game ? formatKickoff(game.kickoffAt) : "",
    ...extra
  };
}

function renderTemplate(template: string, context: TemplateContext) {
  return template.replace(/\{([a-zA-Z][a-zA-Z0-9]*)\}/g, (match, key) => {
    if (!TEMPLATE_PLACEHOLDERS.includes(key)) {
      return match;
    }

    return context[key as keyof TemplateContext] ?? "";
  });
}

function whatsappBrandHeader(context: TemplateContext) {
  return `👑 ${context.brandName ?? "bet Barão by d. Rosa"}

⚽ Trionda • Bolão Copa 2026`;
}

async function sendWhatsappRuleMessage(
  ruleKey: WhatsappNotificationRuleKey,
  phone: string,
  context: TemplateContext
) {
  const rules = await getWhatsappNotificationRules();
  const definition = WHATSAPP_RULE_DEFINITIONS.find(
    (item) => item.key === ruleKey
  );
  const rule = rules[ruleKey];

  if (!definition?.implemented || !rule?.enabled) {
    return { sent: false, skipped: true } as WhatsappSendResult;
  }

  const body = renderTemplate(rule.template, context).trim();

  return sendWhatsappMessage(phone, `${whatsappBrandHeader(context)}\n\n${body}`);
}

async function sendDedupedWhatsappRuleMessage(
  ruleKey: WhatsappNotificationRuleKey,
  phone: string,
  context: TemplateContext,
  dedupeKey: string
) {
  const rules = await getWhatsappNotificationRules();
  const definition = WHATSAPP_RULE_DEFINITIONS.find(
    (item) => item.key === ruleKey
  );
  const rule = rules[ruleKey];

  if (!definition?.implemented || !rule?.enabled) {
    return { sent: false, skipped: true } as WhatsappSendResult;
  }

  const config = await getWhatsappConfig();

  if (!hasSendConfig(config) || !formatWhatsappNumber(phone)) {
    return { sent: false, skipped: true } as WhatsappSendResult;
  }

  const claimed = await claimWhatsappNotification(dedupeKey);

  if (!claimed) {
    return { sent: false, skipped: true } as WhatsappSendResult;
  }

  const body = renderTemplate(rule.template, context).trim();

  return sendWhatsappMessage(phone, `${whatsappBrandHeader(context)}\n\n${body}`);
}

export async function sendPredictionCreatedMessage(
  player: WhatsappPlayer,
  game: WhatsappGame,
  prediction: WhatsappPrediction
) {
  void prediction;
  const config = await getWhatsappConfig();

  return sendWhatsappRuleMessage(
    "predictionCreated",
    player.whatsapp,
    templateContext(config, player, game)
  );
}

export async function sendPredictionUpdatedMessage(
  player: WhatsappPlayer,
  game: WhatsappGame,
  prediction: WhatsappPrediction
) {
  void prediction;
  const config = await getWhatsappConfig();

  return sendWhatsappRuleMessage(
    "predictionUpdated",
    player.whatsapp,
    templateContext(config, player, game)
  );
}

export async function sendPredictionDeletedMessage(
  player: WhatsappPlayer,
  game: WhatsappGame
) {
  const config = await getWhatsappConfig();

  return sendWhatsappRuleMessage(
    "predictionDeleted",
    player.whatsapp,
    templateContext(config, player, game)
  );
}

export async function sendPredictionAdminDeletedMessage(
  player: WhatsappPlayer,
  game: WhatsappGame
) {
  const config = await getWhatsappConfig();

  return sendWhatsappRuleMessage(
    "predictionAdminDeleted",
    player.whatsapp,
    templateContext(config, player, game)
  );
}

export async function sendPredictionPaidMessage(
  player: WhatsappPlayer,
  game: WhatsappGame,
  prediction: WhatsappPrediction
) {
  const config = await getWhatsappConfig();

  return sendDedupedWhatsappRuleMessage(
    "predictionPaid",
    player.whatsapp,
    templateContext(config, player, game),
    `paymentConfirmed:${prediction.id ?? game.id}:${player.id}`
  );
}

export async function sendPaymentPendingMessage(
  player: WhatsappPlayer,
  game: WhatsappGame,
  prediction: WhatsappPrediction
) {
  const config = await getWhatsappConfig();

  return sendDedupedWhatsappRuleMessage(
    "paymentPending",
    player.whatsapp,
    templateContext(config, player, game),
    `paymentPending:${prediction.id ?? game.id}:${player.id}`
  );
}

async function playersForPool(poolId: string, excludePlayerId?: string) {
  return prisma.player.findMany({
    where: {
      poolId,
      ...(excludePlayerId ? { id: { not: excludePlayerId } } : {})
    },
    orderBy: [{ name: "asc" }, { createdAt: "asc" }]
  });
}

async function sendPoolMessage(
  ruleKey: WhatsappNotificationRuleKey,
  players: WhatsappPlayer[],
  contextForPlayer: (player: WhatsappPlayer) => TemplateContext,
  dedupeBase: string
) {
  const results = await Promise.all(
    players.map((player) =>
      sendDedupedWhatsappRuleMessage(
        ruleKey,
        player.whatsapp,
        contextForPlayer(player),
        `${dedupeBase}:${player.id}`
      )
    )
  );

  return summarizeResults(results);
}

export async function sendNewParticipantMessageToPoolMembers(
  player: WhatsappPlayer
) {
  if (!player.poolId) {
    return { sent: false, skipped: true } as WhatsappSendResult;
  }

  const config = await getWhatsappConfig();
  const players = await playersForPool(player.poolId, player.id);
  const poolName = player.pool?.name ?? "Bolão";

  return sendPoolMessage(
    "newParticipant",
    players,
    () =>
      templateContext(config, player, undefined, {
        poolName
      }),
    `newParticipant:${player.id}`
  );
}

export async function sendPredictionMilestoneMessage(gameId: string) {
  const [game, totalPredictions] = await Promise.all([
    prisma.game.findUnique({
      where: { id: gameId },
      select: {
        id: true,
        poolId: true,
        opponent: true,
        opponentFlag: true,
        kickoffAt: true,
        pool: {
          select: {
            name: true
          }
        }
      }
    }),
    prisma.prediction.count({ where: { gameId } })
  ]);

  if (!game?.poolId || totalPredictions === 0 || totalPredictions % 11 !== 0) {
    return { sent: false, skipped: true } as WhatsappSendResult;
  }

  const config = await getWhatsappConfig();
  const players = await playersForPool(game.poolId);

  return sendPoolMessage(
    "predictionMilestone",
    players,
    (player) =>
      templateContext(config, player, game, {
        milestone: String(totalPredictions)
      }),
    `predictionMilestone:${game.id}:${totalPredictions}`
  );
}

export async function sendGameFinalizedMessages(gameId: string) {
  const game = await prisma.game.findUnique({
    where: { id: gameId },
    select: {
      id: true,
      poolId: true,
      opponent: true,
      opponentFlag: true,
      kickoffAt: true,
      brazilScore: true,
      opponentScore: true,
      finalizedWinningScoreLabel: true,
      finalizedWinnersJson: true,
      pool: {
        select: {
          name: true
        }
      }
    }
  });

  if (!game?.poolId || game.brazilScore === null || game.opponentScore === null) {
    return { sent: false, skipped: true } as WhatsappSendResult;
  }

  const config = await getWhatsappConfig();
  const scoreLabel =
    game.finalizedWinningScoreLabel ?? `${game.brazilScore} x ${game.opponentScore}`;
  const winners = parseFinalizedWinners(game.finalizedWinnersJson);
  const winnersLabel =
    winners.length > 0
      ? `Ganhadores: ${winners
          .map((winner) => `${winner.name} (${winner.predictionLabel})`)
          .join(", ")}.`
      : "Sem ganhadores com placar exato neste jogo.";
  const players = await playersForPool(game.poolId);
  const resultContext = (player: WhatsappPlayer) =>
    templateContext(config, player, game, {
      scoreLabel,
      winnersLabel
    });
  const [resultMessages, winnerMessages, individualPrizeMessages] =
    await Promise.all([
      sendPoolMessage(
        "resultPublished",
        players,
        resultContext,
        `resultPublished:${game.id}`
      ),
      sendPoolMessage(
        "winnersPublished",
        players,
        resultContext,
        `winnersPublished:${game.id}`
      ),
      Promise.all(
        winners.map((winner) =>
          sendDedupedWhatsappRuleMessage(
            "individualPrize",
            winner.whatsapp,
            templateContext(
              config,
              {
                id: winner.playerId,
                name: winner.name,
                whatsapp: winner.whatsapp,
                poolId: game.poolId
              },
              game,
              {
                scoreLabel,
                winnersLabel
              }
            ),
            `individualPrize:${game.id}:${winner.whatsapp}`
          )
        )
      ).then(summarizeResults)
    ]);

  return summarizeResults([
    resultMessages,
    winnerMessages,
    individualPrizeMessages
  ]);
}

function lockAtForGame(kickoffAt: Date) {
  return new Date(kickoffAt.getTime() - 10 * 60_000);
}

function isReminderDue(target: Date, now: Date) {
  const diff = now.getTime() - target.getTime();

  return diff >= 0 && diff <= 15 * 60_000;
}

export async function sendPredictionClosingReminderMessages(now = new Date()) {
  const games = await prisma.game.findMany({
    where: {
      poolId: { not: null },
      status: "ABERTO",
      finishedAt: null
    },
    select: {
      id: true,
      poolId: true,
      opponent: true,
      opponentFlag: true,
      kickoffAt: true,
      pool: {
        select: {
          name: true
        }
      }
    },
    orderBy: [{ kickoffAt: "asc" }]
  });
  const config = await getWhatsappConfig();
  const results: WhatsappSendResult[] = [];

  for (const game of games) {
    if (!game.poolId) {
      continue;
    }

    const lockAt = lockAtForGame(game.kickoffAt);
    const windows = [
      {
        hours: 6,
        ruleKey: "reminder6h" as const,
        label: "6 horas"
      },
      {
        hours: 1,
        ruleKey: "reminder1h" as const,
        label: "1 hora"
      }
    ];

    for (const reminder of windows) {
      const target = new Date(lockAt.getTime() - reminder.hours * 60 * 60_000);

      if (!isReminderDue(target, now)) {
        continue;
      }

      const players = await prisma.player.findMany({
        where: {
          poolId: game.poolId,
          predictions: {
            none: {
              gameId: game.id
            }
          }
        },
        orderBy: [{ name: "asc" }, { createdAt: "asc" }]
      });

      results.push(
        await sendPoolMessage(
          reminder.ruleKey,
          players,
          (player) =>
            templateContext(config, player, game, {
              closingWindow: reminder.label
            }),
          `predictionReminder:${game.id}:${reminder.hours}h`
        )
      );
    }
  }

  return summarizeResults(results);
}

export async function sendNewGameMessageToPlayers(game: WhatsappGame) {
  if (!game.poolId || game.newGameWhatsappSentAt) {
    return { sent: false, skipped: true } as WhatsappSendResult;
  }

  const poolId = game.poolId;
  const config = await getWhatsappConfig();

  if (!hasSendConfig(config)) {
    return { sent: false, skipped: true } as WhatsappSendResult;
  }

  const [pool, players] = await Promise.all([
    prisma.pool.findUnique({
      where: { id: poolId },
      select: { name: true }
    }),
    prisma.player.findMany({
      where: { poolId },
      orderBy: [{ name: "asc" }, { createdAt: "asc" }]
    })
  ]);
  const scopedGame = {
    ...game,
    pool
  };

  const results = await Promise.all(
    players.map((player) =>
      sendWhatsappRuleMessage(
        "newGame",
        player.whatsapp,
        templateContext(config, player, scopedGame)
      )
    )
  );

  if (results.some((result) => result.sent)) {
    await prisma.game.update({
      where: { id: game.id },
      data: { newGameWhatsappSentAt: new Date() }
    });
  }

  return {
    sent: results.some((result) => result.sent),
    skipped: results.every((result) => result.skipped),
    warning: firstWarning(results)
  } as WhatsappSendResult;
}

export async function testWhatsappMessage() {
  const config = await getWhatsappConfig();

  return sendWhatsappRuleMessage(
    "testMessage",
    config.testNumber,
    templateContext(config, undefined, undefined, {
      testMessage:
        config.testMessage ||
        "se você recebeu esta mensagem, a Evolution API está conectada corretamente."
    })
  );
}

export async function sendAdminPlayerCreatedMessage(player: WhatsappPlayer) {
  const config = await getWhatsappConfig();

  return sendWhatsappRuleMessage(
    "adminPlayerCreated",
    player.whatsapp,
    templateContext(config, player)
  );
}

export function publicWhatsappConfig(config: WhatsappConfig) {
  return {
    baseUrl: config.baseUrl,
    instanceName: config.instanceName,
    apiKey: "",
    apiKeyConfigured: Boolean(config.apiKey),
    siteUrl: config.siteUrl,
    testNumber: config.testNumber,
    testMessage: config.testMessage
  };
}
