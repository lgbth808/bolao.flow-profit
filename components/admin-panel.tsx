"use client";

import Image from "next/image";
import { FormEvent, useEffect, useMemo, useState } from "react";
import type { AdminGame, AdminPoolData } from "@/lib/types";
import { formatBrasiliaDateTime, toBrasiliaDateTimeLocal } from "@/lib/datetime";
import { getOpponentFlag, WORLD_CUP_2026_TEAMS } from "@/lib/flags";
import { WhatsappInput } from "@/components/whatsapp-input";

type ApiResult<T> = T & {
  error?: string;
};

type FixtureCandidate = {
  fixtureId: number;
  kickoffAt: string;
  homeName: string;
  awayName: string;
  opponent: string;
  round: string;
  statusShort: string | null;
  statusLong: string | null;
  elapsed: number | null;
  brazilScore: number;
  opponentScore: number;
  suggestedStatus: "ABERTO" | "ENCERRADO";
};

type TeamCandidate = {
  id: number;
  name: string;
  code: string | null;
  country: string | null;
  national: boolean | null;
  logo: string | null;
};

type LeagueCandidate = {
  id: number;
  name: string;
  type: string | null;
  country: string | null;
  logo: string | null;
  season: number | null;
};

type WhatsappConfigForm = {
  baseUrl: string;
  instanceName: string;
  apiKey: string;
  apiKeyConfigured: boolean;
  siteUrl: string;
  testNumber: string;
  testMessage: string;
};

type AdminSection =
  | "communities"
  | "events"
  | "contestTypes"
  | "archived"
  | "api"
  | "whatsapp"
  | "games"
  | "players"
  | "finance"
  | "predictions"
  | "audit";

type AdminModal = "pool" | "game" | null;
type PaymentFilter = "TODOS" | "PAGO" | "PENDENTE";
type PlayerSort = "PENDENCIAS" | "NOME" | "BOLAO" | "MOVIMENTO";

const LEGACY_PREDICTION_RULE =
  "Vale apenas para palpites de 1º e 2º tempos.";
const DEFAULT_PREDICTION_RULE =
  "Vale para o placar do 1º e 2º tempos + prorrogação, caso haja.";
const AUTO_UPDATE_STORAGE_KEY = "bolao-d-rosa-api-football-auto-update";
function formatDateTime(value: string) {
  return formatBrasiliaDateTime(value);
}

function displayPredictionRule(value: string) {
  return value === LEGACY_PREDICTION_RULE ? DEFAULT_PREDICTION_RULE : value;
}

function toDateTimeLocal(value: string) {
  return toBrasiliaDateTimeLocal(value);
}

function nullableScore(value: FormDataEntryValue | null) {
  if (value === null || String(value).trim() === "") {
    return null;
  }

  return Number(value);
}

function formatDecimalInput(value: number) {
  return value.toFixed(2).replace(".", ",");
}

function auditActionLabel(action: string) {
  if (action === "EXCLUIDO") {
    return "EXCLUÍDO";
  }

  if (action === "EXCLUIDO_ADMIN") {
    return "EXCLUÍDO PELO ADMIN";
  }

  return action;
}

function evolutionManagerUrl(baseUrl: string) {
  const normalized = baseUrl.trim().replace(/\/+$/, "");
  return normalized ? `${normalized}/manager` : "";
}

function gamePayload(form: HTMLFormElement) {
  const formData = new FormData(form);

  return {
    poolId: String(formData.get("poolId") ?? ""),
    eventId: String(formData.get("eventId") ?? ""),
    opponent: String(formData.get("opponent") ?? ""),
    phase: String(formData.get("phase") ?? ""),
    kickoffAt: String(formData.get("kickoffAt") ?? ""),
    valorBolao: String(formData.get("valorBolao") ?? "0"),
    scoreSourceUrl: String(formData.get("scoreSourceUrl") ?? ""),
    apiFootballFixtureId: String(formData.get("apiFootballFixtureId") ?? ""),
    predictionRule:
      displayPredictionRule(
        String(formData.get("predictionRule") ?? "").trim()
      ) || DEFAULT_PREDICTION_RULE,
    status: String(formData.get("status") ?? "ABERTO"),
    brazilScore: nullableScore(formData.get("brazilScore")),
    opponentScore: nullableScore(formData.get("opponentScore")),
    hidePredictionsUntilLocked: formData.get("hidePredictionsUntilLocked") === "on"
  };
}

async function readApi<T>(response: Response): Promise<T> {
  const payload = (await response.json()) as ApiResult<T>;

  if (!response.ok) {
    throw new Error(payload.error ?? "Erro inesperado.");
  }

  return payload as T;
}

function statusForForm(status: string) {
  return status === "ABERTO" ? "ABERTO" : "ENCERRADO";
}

function normalizeFilterText(value: unknown) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function matchesPaymentFilter(isPaid: boolean, filter: PaymentFilter) {
  if (filter === "PAGO") {
    return isPaid;
  }

  if (filter === "PENDENTE") {
    return !isPaid;
  }

  return true;
}

function Field({
  label,
  children,
  asLabel = true
}: {
  label: string;
  children: React.ReactNode;
  asLabel?: boolean;
}) {
  const className = "grid gap-1 text-sm font-semibold text-coal";

  if (!asLabel) {
    return (
      <div className={className}>
        <span>{label}</span>
        {children}
      </div>
    );
  }

  return (
    <label className={className}>
      {label}
      {children}
    </label>
  );
}

function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`h-10 rounded-md border border-line px-3 text-sm font-normal text-ink outline-none transition focus:border-field focus:ring-2 focus:ring-field/15 ${
        props.className ?? ""
      }`}
    />
  );
}

function SelectInput(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={`h-10 rounded-md border border-line bg-white px-3 text-sm font-normal text-ink outline-none transition focus:border-field focus:ring-2 focus:ring-field/15 ${
        props.className ?? ""
      }`}
    />
  );
}

function OpponentField({
  defaultValue = "",
  value,
  onValueChange
}: {
  defaultValue?: string;
  value?: string;
  onValueChange?: (value: string) => void;
}) {
  const opponentOptions = WORLD_CUP_2026_TEAMS.filter(
    (team) => team.name !== "Brasil"
  );
  const [internalOpponent, setInternalOpponent] = useState(defaultValue);
  const opponent = value ?? internalOpponent;
  const hasKnownOpponent = opponentOptions.some(
    (team) => team.name === opponent
  );
  const isCustomOpponent = opponent !== "" && !hasKnownOpponent;
  function handleOpponentChange(nextValue: string) {
    if (value === undefined) {
      setInternalOpponent(nextValue);
    }

    onValueChange?.(nextValue);
  }

  return (
    <Field label="Adversário">
      <div className="grid grid-cols-[52px_1fr] gap-2">
        <div className="flex h-10 items-center justify-center rounded-md border border-line bg-mist text-2xl">
          {getOpponentFlag(opponent)}
        </div>
        <SelectInput
          name="opponent"
          value={opponent}
          onChange={(event) => handleOpponentChange(event.target.value)}
          required
        >
          <option value="">Selecione a seleção</option>
          {isCustomOpponent ? (
            <option value={opponent}>{opponent}</option>
          ) : null}
          {opponentOptions.map((team) => (
            <option key={team.name} value={team.name}>
              {team.flag} {team.name}
            </option>
          ))}
        </SelectInput>
      </div>
    </Field>
  );
}

function ScoreFields({ game }: { game?: AdminGame }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <Field label="Placar Brasil">
        <TextInput
          name="brazilScore"
          type="number"
          min={0}
          max={30}
          defaultValue={game?.brazilScore ?? 0}
        />
      </Field>
      <Field label="Placar adversário">
        <TextInput
          name="opponentScore"
          type="number"
          min={0}
          max={30}
          defaultValue={game?.opponentScore ?? 0}
        />
      </Field>
    </div>
  );
}


type AdminEventRow = {
  id: string;
  name: string;
  description?: string | null;
  logoUrl?: string | null;
  category: string;
  type?: string | null;
  status: string;
  startsAt?: string | null;
  endsAt?: string | null;
  eventCommunities?: Array<{
    pool?: {
      id: string;
      name: string;
    } | null;
  }>;
};

function statusBadgeStyle(status?: string | null) {
  switch (status) {
    case "FECHADO":
      return { backgroundColor: "#dc2626", color: "#ffffff" };
    case "EM ANDAMENTO":
      return { backgroundColor: "#16a34a", color: "#ffffff" };
    case "FINALIZADO":
      return { backgroundColor: "#86198f", color: "#ffffff" };
    case "ARQUIVADO":
      return { backgroundColor: "#000000", color: "#ffffff" };
    case "ABERTO":
    default:
      return { backgroundColor: "#2563eb", color: "#ffffff" };
  }
}

async function uploadCommunityLogo(poolId: string, file: File) {
  const formData = new FormData();
  formData.append("poolId", poolId);
  formData.append("file", file);

  const payload = await readApi(
    await fetch("/api/admin/uploads/community-logo", {
      method: "POST",
      body: formData
    })
  ) as any;

  const logoUrl = payload?.logoUrl ?? payload?.data?.logoUrl ?? payload?.result?.logoUrl;

  if (!logoUrl) {
    throw new Error("Upload não retornou logoUrl.");
  }

  return String(logoUrl);
}

export function AdminPanel({ initialData }: { initialData: AdminPoolData }) {
  const [data, setData] = useState(initialData);
  const [activeSection, setActiveSection] = useState<AdminSection>("communities");
  const [adminEvents, setAdminEvents] = useState<AdminEventRow[]>([]);

  useEffect(() => {
    if (activeSection !== "events" && activeSection !== "games") return;

    let cancelled = false;

    fetch("/api/admin/events")
      .then((response) => response.json())
      .then((payload) => {
        if (!cancelled && payload?.events) {
          setAdminEvents(payload.events);
        }
      })
      .catch(() => {
        if (!cancelled) setAdminEvents([]);
      });

    return () => {
      cancelled = true;
    };
  }, [activeSection]);


  const [activeModal, setActiveModal] = useState<AdminModal>(null);
  const [apiKey, setApiKey] = useState("");
  const [fixtureCandidates, setFixtureCandidates] = useState<FixtureCandidate[]>([]);
  const [teamCandidates, setTeamCandidates] = useState<TeamCandidate[]>([]);
  const [leagueCandidates, setLeagueCandidates] = useState<LeagueCandidate[]>([]);
  const [whatsappConfig, setWhatsappConfig] = useState<WhatsappConfigForm>({
    baseUrl: "",
    instanceName: "",
    apiKey: "",
    apiKeyConfigured: initialData.whatsappConfigured,
    siteUrl: "",
    testNumber: "",
    testMessage: ""
  });
  const [fixturePoolId, setFixturePoolId] = useState(
    initialData.adminPools[0]?.id ?? ""
  );
  const [fixtureValue, setFixtureValue] = useState("20,00");
  const [newGameOpponent, setNewGameOpponent] = useState("");
  const [newGameEventId, setNewGameEventId] = useState("");
  const [newGamePhase, setNewGamePhase] = useState("");
  const [newGameKickoffAt, setNewGameKickoffAt] = useState("");
  const [newGameFixtureId, setNewGameFixtureId] = useState("");
  const [gameModalFixtureCandidates, setGameModalFixtureCandidates] = useState<
    FixtureCandidate[]
  >([]);
  const [gameModalFixtureStatus, setGameModalFixtureStatus] = useState("");
  const [autoUpdateEnabled, setAutoUpdateEnabled] = useState(false);
  const [financeSearch, setFinanceSearch] = useState("");
  const [financeGameId, setFinanceGameId] = useState("");
  const [financePaymentFilter, setFinancePaymentFilter] =
    useState<PaymentFilter>("TODOS");
  const [playerSort, setPlayerSort] = useState<PlayerSort>("PENDENCIAS");
  const [predictionSearch, setPredictionSearch] = useState("");
  const [predictionGameId, setPredictionGameId] = useState("");
  const [predictionPaymentFilter, setPredictionPaymentFilter] =
    useState<PaymentFilter>("TODOS");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isBusy, setIsBusy] = useState(false);

  const filteredFinanceEntries = useMemo(() => {
    const search = normalizeFilterText(financeSearch);

    return data.adminFinanceEntries.filter((entry) => {
      const searchText = normalizeFilterText(
        `${entry.playerName} ${entry.playerWhatsapp} ${entry.gameLabel} ${entry.predictionLabel} ${entry.amountFormatted}`
      );

      return (
        (!search || searchText.includes(search)) &&
        (!financeGameId || entry.gameId === financeGameId) &&
        matchesPaymentFilter(entry.isPaid, financePaymentFilter)
      );
    });
  }, [
    data.adminFinanceEntries,
    financeGameId,
    financePaymentFilter,
    financeSearch
  ]);

  const filteredAdminPredictions = useMemo(() => {
    const search = normalizeFilterText(predictionSearch);

    return data.adminPredictions.filter((prediction) => {
      const searchText = normalizeFilterText(
        `${prediction.playerName} ${prediction.playerWhatsapp} ${prediction.gameLabel} ${prediction.predictionLabel}`
      );

      return (
        (!search || searchText.includes(search)) &&
        (!predictionGameId || prediction.gameId === predictionGameId) &&
        matchesPaymentFilter(prediction.isPaid, predictionPaymentFilter)
      );
    });
  }, [
    data.adminPredictions,
    predictionGameId,
    predictionPaymentFilter,
    predictionSearch
  ]);

  const playerFinanceSummary = useMemo(() => {
    const summary = new Map<string, { total: number; pending: number }>();

    for (const entry of data.adminFinanceEntries) {
      const current = summary.get(entry.playerId) ?? { total: 0, pending: 0 };

      summary.set(entry.playerId, {
        total: current.total + 1,
        pending: current.pending + (entry.isPaid ? 0 : 1)
      });
    }

    return summary;
  }, [data.adminFinanceEntries]);

  const sortedAdminPlayers = useMemo(() => {
    return [...data.adminPlayers].sort((first, second) => {
      const firstSummary =
        playerFinanceSummary.get(first.id) ?? { total: 0, pending: 0 };
      const secondSummary =
        playerFinanceSummary.get(second.id) ?? { total: 0, pending: 0 };

      if (playerSort === "PENDENCIAS") {
        const firstHasPending = firstSummary.pending > 0 ? 1 : 0;
        const secondHasPending = secondSummary.pending > 0 ? 1 : 0;

        if (firstHasPending !== secondHasPending) {
          return secondHasPending - firstHasPending;
        }

        if (firstSummary.pending !== secondSummary.pending) {
          return secondSummary.pending - firstSummary.pending;
        }
      }

      if (playerSort === "BOLAO") {
        const poolComparison = (first.poolName ?? "").localeCompare(
          second.poolName ?? "",
          "pt-BR"
        );

        if (poolComparison !== 0) {
          return poolComparison;
        }
      }

      if (playerSort === "MOVIMENTO") {
        if (firstSummary.total !== secondSummary.total) {
          return secondSummary.total - firstSummary.total;
        }
      }

      return first.name.localeCompare(second.name, "pt-BR");
    });
  }, [data.adminPlayers, playerFinanceSummary, playerSort]);

  async function refresh() {
    const response = await fetch("/api/admin", { cache: "no-store" });
    setData(await readApi<AdminPoolData>(response));
  }

  async function loadWhatsappConfig() {
    const response = await fetch("/api/admin/settings/whatsapp", {
      cache: "no-store"
    });
    const result = await readApi<{ config: WhatsappConfigForm }>(response);

    setWhatsappConfig((current) => ({
      ...result.config,
      apiKey: current.apiKey
    }));
  }

  useEffect(() => {
    const timer = window.setInterval(() => {
      refresh().catch(() => undefined);
    }, 60_000);

    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadWhatsappConfig().catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setAutoUpdateEnabled(
      window.localStorage.getItem(AUTO_UPDATE_STORAGE_KEY) === "true"
    );
  }, []);

  useEffect(() => {
    if (!fixturePoolId && data.adminPools[0]?.id) {
      setFixturePoolId(data.adminPools[0].id);
    }
  }, [data.adminPools, fixturePoolId]);

  useEffect(() => {
    if (!autoUpdateEnabled) {
      return;
    }

    const timer = window.setInterval(() => {
      runAutoSync().catch(() => undefined);
    }, 5 * 60_000);

    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoUpdateEnabled]);

  async function submitJson<T>(
    url: string,
    method: "POST" | "PATCH" | "DELETE",
    payload: unknown,
    successMessage: string
  ) {
    setIsBusy(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: payload === undefined ? undefined : JSON.stringify(payload)
      });

      const result = await readApi<T & { whatsappWarning?: string | null }>(
        response
      );
      await refresh();
      setMessage(result.whatsappWarning || successMessage);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Erro na operação.");
    } finally {
      setIsBusy(false);
    }
  }

  async function handleCreateGame(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submitJson("/api/admin/games", "POST", gamePayload(event.currentTarget), "Disputa cadastrada.");
    event.currentTarget.reset();
    resetNewGameFormState();
    setActiveModal(null);
  }

  async function handleSearchFixtures(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);

    setIsBusy(true);
    setError("");
    setMessage("");
    setFixtureCandidates([]);

    try {
      const response = await fetch("/api/admin/fixtures/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leagueId: String(formData.get("leagueId") ?? ""),
          season: String(formData.get("season") ?? ""),
          teamId: String(formData.get("teamId") ?? ""),
          date: String(formData.get("date") ?? "")
        })
      });
      const result = await readApi<{ fixtures: FixtureCandidate[] }>(response);

      setFixtureCandidates(result.fixtures);
      setMessage(
        result.fixtures.length === 0
          ? "Nenhum jogo do Brasil encontrado para esses filtros."
          : `${result.fixtures.length} jogo(s) encontrado(s).`
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Erro ao buscar jogos.");
    } finally {
      setIsBusy(false);
    }
  }

  async function handleSearchTeams(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);

    setIsBusy(true);
    setError("");
    setMessage("");
    setTeamCandidates([]);

    try {
      const response = await fetch("/api/admin/teams/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          search: String(formData.get("search") ?? ""),
          country: String(formData.get("country") ?? ""),
          code: String(formData.get("code") ?? "")
        })
      });
      const result = await readApi<{ teams: TeamCandidate[] }>(response);

      setTeamCandidates(result.teams);
      setMessage(
        result.teams.length === 0
          ? "Nenhum time encontrado para esses filtros."
          : `${result.teams.length} time(s) encontrado(s).`
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Erro ao buscar times.");
    } finally {
      setIsBusy(false);
    }
  }

  async function handleSearchLeagues(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);

    setIsBusy(true);
    setError("");
    setMessage("");
    setLeagueCandidates([]);

    try {
      const response = await fetch("/api/admin/leagues/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          search: String(formData.get("search") ?? ""),
          country: String(formData.get("country") ?? ""),
          season: String(formData.get("season") ?? ""),
          current: formData.get("current") === "on"
        })
      });
      const result = await readApi<{ leagues: LeagueCandidate[] }>(response);

      setLeagueCandidates(result.leagues);
      setMessage(
        result.leagues.length === 0
          ? "Nenhuma liga/campeonato encontrada para esses filtros."
          : `${result.leagues.length} liga(s)/campeonato(s) encontrado(s).`
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Erro ao buscar ligas.");
    } finally {
      setIsBusy(false);
    }
  }

  async function saveWhatsappSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submitJson(
      "/api/admin/settings/whatsapp",
      "POST",
      whatsappConfig,
      "Configuração WhatsApp salva."
    );
    setWhatsappConfig((current) => ({ ...current, apiKey: "" }));
    await loadWhatsappConfig();
  }

  async function testWhatsappSettings() {
    setIsBusy(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/admin/settings/whatsapp/test", {
        method: "POST"
      });
      const result = await readApi<{
        sent: boolean;
        skipped: boolean;
        warning?: string;
      }>(response);

      setMessage(
        result.warning ??
          (result.sent
            ? "Mensagem de teste enviada."
            : "WhatsApp não enviado: confira configuração e número de teste.")
      );
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Erro ao testar WhatsApp."
      );
    } finally {
      setIsBusy(false);
    }
  }

  async function createGameFromFixture(fixture: FixtureCandidate) {
    await submitJson(
      "/api/admin/games",
      "POST",
      {
        poolId: fixturePoolId,
        opponent: fixture.opponent,
        phase: fixture.round,
        kickoffAt: fixture.kickoffAt,
        valorBolao: fixtureValue,
        apiFootballFixtureId: String(fixture.fixtureId),
        predictionRule: DEFAULT_PREDICTION_RULE,
        status: statusForForm(fixture.suggestedStatus),
        brazilScore: fixture.brazilScore,
        opponentScore: fixture.opponentScore,
        hidePredictionsUntilLocked: true
      },
      `Jogo Brasil x ${fixture.opponent} cadastrado.`
    );
  }

  function resetNewGameFormState() {
    setNewGameOpponent("");
    setNewGameEventId("");
    setNewGamePhase("");
    setNewGameKickoffAt("");
    setNewGameFixtureId("");
    setGameModalFixtureCandidates([]);
    setGameModalFixtureStatus("");
  }

  function openGameModal() {
    resetNewGameFormState();
    setActiveModal("game");
  }

  async function searchFixturesForGameModal(form: HTMLFormElement | null) {
    if (!form) {
      return;
    }

    const formData = new FormData(form);
    const kickoffAt = String(formData.get("kickoffAt") ?? "");

    setIsBusy(true);
    setError("");
    setGameModalFixtureStatus("");
    setGameModalFixtureCandidates([]);

    try {
      const response = await fetch("/api/admin/fixtures/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leagueId: String(formData.get("apiFootballLeagueId") ?? ""),
          season: String(formData.get("apiFootballSeason") ?? ""),
          teamId:
            String(formData.get("apiFootballBrazilTeamId") ?? "") ||
            String(formData.get("apiFootballOpponentTeamId") ?? ""),
          date: kickoffAt ? kickoffAt.slice(0, 10) : ""
        })
      });
      const result = await readApi<{ fixtures: FixtureCandidate[] }>(response);

      setGameModalFixtureCandidates(result.fixtures);
      setGameModalFixtureStatus(
        result.fixtures.length === 0
          ? "Nenhum fixture encontrado para esses dados."
          : "Selecione o fixture correto para preencher o jogo."
      );
    } catch (caught) {
      setGameModalFixtureStatus("");
      setError(
        caught instanceof Error
          ? caught.message
          : "Erro ao buscar fixture para este jogo."
      );
    } finally {
      setIsBusy(false);
    }
  }

  function applyFixtureToGameModal(fixture: FixtureCandidate) {
    setNewGameOpponent(fixture.opponent);
    setNewGamePhase(fixture.round);
    setNewGameKickoffAt(toDateTimeLocal(fixture.kickoffAt));
    setNewGameFixtureId(String(fixture.fixtureId));
    setGameModalFixtureCandidates([]);
    setGameModalFixtureStatus(
      `Fixture ${fixture.fixtureId} aplicado ao cadastro do jogo.`
    );
  }

  async function handleCreatePool(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);

    await submitJson(
      "/api/admin/pools",
      "POST",
      {
        name: String(formData.get("name") ?? ""),
        pixKey: String(formData.get("pixKey") ?? ""),
        pixOwner: String(formData.get("pixOwner") ?? "")
      },
      "Comunidade cadastrada."
    );
    event.currentTarget.reset();
    setActiveModal(null);
  }

  async function handleUpdatePool(
    event: FormEvent<HTMLFormElement>,
    poolId: string
  ) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);

    await submitJson(
      `/api/admin/pools/${poolId}`,
      "PATCH",
      {
        name: String(formData.get("name") ?? ""),
        pixKey: String(formData.get("pixKey") ?? ""),
        pixOwner: String(formData.get("pixOwner") ?? "")
      },
      "Comunidade atualizada."
    );
  }

  async function deletePool(poolId: string) {
    if (
      !window.confirm(
        "Excluir este bolão? Os jogos e palpites ligados a ele também serão removidos."
      )
    ) {
      return;
    }

    await submitJson(
      `/api/admin/pools/${poolId}`,
      "DELETE",
      undefined,
      "Comunidade excluída."
    );
  }

  async function saveApiKey(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submitJson(
      "/api/admin/settings/api-football-key",
      "POST",
      { apiKey },
      "API Key API-Football salva."
    );
    setApiKey("");
  }

  async function handleUpdateGame(
    event: FormEvent<HTMLFormElement>,
    gameId: string
  ) {
    event.preventDefault();
    await submitJson(
      `/api/admin/games/${gameId}`,
      "PATCH",
      gamePayload(event.currentTarget),
      "Jogo atualizado."
    );
  }

  async function closeGame(gameId: string) {
    await submitJson(
      `/api/admin/games/${gameId}`,
      "PATCH",
      { status: "ENCERRADO" },
      "Jogo finalizado."
    );
  }

  async function syncScore(gameId: string) {
    await submitJson(
      "/api/admin/scores/sync",
      "POST",
      { gameId },
      "Sincronização do placar executada."
    );
  }

  async function runAutoSync() {
    setError("");

    try {
      const response = await fetch("/api/admin/scores/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force: false })
      });

      await readApi(response);
      await refresh();
      setMessage("Atualização automática executada.");
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Erro na atualização automática."
      );
    }
  }

  function startAutoUpdate() {
    window.localStorage.setItem(AUTO_UPDATE_STORAGE_KEY, "true");
    setAutoUpdateEnabled(true);
    runAutoSync().catch(() => undefined);
  }

  function stopAutoUpdate() {
    window.localStorage.removeItem(AUTO_UPDATE_STORAGE_KEY);
    setAutoUpdateEnabled(false);
    setMessage("Atualização automática desativada.");
  }

  async function deleteGame(gameId: string) {
    if (!window.confirm("Excluir este jogo e todos os palpites dele?")) {
      return;
    }

    await submitJson(
      `/api/admin/games/${gameId}`,
      "DELETE",
      undefined,
      "Jogo excluído."
    );
  }

  async function handleCreatePlayer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);

    await submitJson(
      "/api/admin/players",
      "POST",
      {
        name: String(formData.get("name") ?? ""),
        whatsapp: String(formData.get("whatsapp") ?? ""),
        poolId: String(formData.get("poolId") ?? "")
      },
      "Palpiteiro cadastrado. Ele criará a senha no primeiro acesso."
    );
    form.reset();
  }

  async function handleUpdatePlayer(
    event: FormEvent<HTMLFormElement>,
    playerId: string
  ) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);

    await submitJson(
      `/api/admin/players/${playerId}`,
      "PATCH",
      {
        name: String(formData.get("name") ?? ""),
        whatsapp: String(formData.get("whatsapp") ?? "")
      },
      "Palpiteiro atualizado."
    );
  }

  async function resetPlayerPin(playerId: string) {
    await submitJson(
      `/api/admin/players/${playerId}`,
      "PATCH",
      { resetPin: true },
      "Senha resetada. O palpiteiro criará nova senha no próximo acesso."
    );
  }

  async function deletePlayer(playerId: string) {
    if (!window.confirm("Excluir este palpiteiro e todos os palpites dele?")) {
      return;
    }

    await submitJson(
      `/api/admin/players/${playerId}`,
      "DELETE",
      undefined,
      "Palpiteiro excluído."
    );
  }

  async function deleteAdminPrediction(predictionId: string) {
    if (
      !window.confirm(
        "Excluir este palpite? O palpiteiro será avisado por WhatsApp se a integração estiver configurada."
      )
    ) {
      return;
    }

    await submitJson(
      `/api/admin/predictions/${predictionId}`,
      "DELETE",
      undefined,
      "Palpite excluído pelo admin."
    );
  }

  async function setPredictionPaid(predictionId: string, paid: boolean) {
    await submitJson(
      `/api/admin/predictions/${predictionId}/payment`,
      "PATCH",
      { paid },
      paid ? "Pagamento baixado." : "Pagamento marcado como pendente."
    );
  }

  function financeEntriesForPlayer(playerId: string) {
    return data.adminFinanceEntries.filter((entry) => entry.playerId === playerId);
  }

  function winnerForGame(gameId: string) {
    return data.winners.find((winner) => winner.gameId === gameId);
  }

  return (
    <main
      className="min-h-screen bg-[#f7f7f9]"
    >
      <header className="border-b border-sky-500/30 bg-white/95 backdrop-blur">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-4 px-4 py-4 lg:grid-cols-[300px_1fr_300px] lg:px-6">
          <div className="flex justify-center lg:justify-start">
            <img
              src="/brand/logos/logo_flowbets.png"
              alt="FLOW bets"
              className="h-36 w-auto rounded-[1.65rem] object-contain shadow-sm sm:h-40"
            />
          </div>

          <div className="text-center">
            <p className="text-base font-semibold text-coal/75">
              Painel administrativo da plataforma F.L.O.W. bets
            </p>
          </div>

          <div className="flex justify-center gap-2 lg:justify-end">
            <a
              href="/"
              className="rounded-md border border-sky-500/35 bg-white px-4 py-2 text-sm font-bold text-ink transition hover:-translate-y-0.5 hover:shadow-panel"
            >
              Página pública
            </a>
            <form action="/api/admin/logout" method="post">
              <button
                type="submit"
                className="rounded-md border border-pink-400 bg-white px-4 py-2 text-sm font-bold text-pink-600 transition hover:-translate-y-0.5 hover:shadow-panel"
              >
                Sair
              </button>
            </form>
          </div>
        </div>
      </header>

      <nav className="relative z-30 mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-2 px-4 py-3 text-sm font-semibold lg:px-6">
        {[
          ["ESTRUTURA", [["communities", "Comunidades"], ["events", "Eventos"], ["games", "Disputas"], ["contestTypes", "Tipos"], ["archived", "Itens arquivados"]]],
          ["OPERAÇÃO", [["players", "Palpiteiros"], ["predictions", "Palpites"]]],
          ["FINANCEIRO", [["finance", "Financeiro"], ["audit", "Auditoria"]]],
          ["COMUNICAÇÃO", [["whatsapp", "WhatsApp"]]],
          ["INTEGRAÇÕES", [["api", "API-Football"]]]
        ].map(([groupLabel, items]) => (
          <div key={String(groupLabel)} className="group relative px-1 pb-3">
            <button
              type="button"
              className="rounded-full border border-sky-500/25 bg-white/95 px-4 py-2 text-[0.72rem] font-bold uppercase tracking-[0.13em] text-coal/70 shadow-sm transition hover:border-field/40 hover:text-field"
            >
              {String(groupLabel)} ▼
            </button>

            <div className="pointer-events-none absolute left-1/2 top-[calc(100%-0.65rem)] grid min-w-52 -translate-x-1/2 gap-1 rounded-2xl border border-sky-500/20 bg-white/95 p-2 opacity-0 shadow-panel backdrop-blur transition duration-150 group-hover:pointer-events-auto group-hover:opacity-100">
              <div className="absolute -top-3 left-0 h-3 w-full" />
              {(items as Array<[AdminSection, string]>).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveSection(key)}
                  className={`rounded-xl px-4 py-2 text-left text-sm font-bold transition ${
                    activeSection === key
                      ? "bg-field text-white shadow-sm"
                      : "text-ink hover:bg-sky-50"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="mx-auto grid max-w-7xl gap-5 px-4 py-6 lg:grid-cols-[0.95fr_1.35fr] lg:px-6">
        {activeSection === "communities" ? (
          <section id="admin-comunidades" className="rounded-3xl border border-sky-500/20 bg-white/95 p-5 shadow-panel backdrop-blur lg:col-span-2">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold text-ink">Comunidades</h2>

              </div>

              <button
                type="button"
                onClick={() => {
                  document
                    .getElementById("modal-create-community")
                    ?.dispatchEvent(new Event("open-modal", { bubbles: true }));
                  (document.getElementById("modal-create-community") as HTMLDialogElement | null)?.showModal();
                }}
                className="rounded-md bg-field px-4 py-2 text-sm font-bold text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-panel"
              >
                + Nova comunidade
              </button>
            </div>

            <div className="mt-5 grid gap-2">
              <div className="hidden grid-cols-[88px_minmax(240px,1.35fr)_120px_minmax(210px,1fr)_minmax(180px,1fr)_190px] items-center gap-3 px-3 text-[0.68rem] font-bold uppercase tracking-[0.10em] text-coal/45 md:grid">
                <span>Logo</span>
                <span>Comunidade</span>
                <span>Status</span>
                <span>Financeiro</span>
                <span>PIX</span>
                <span>Ações</span>
              </div>

              {data.adminPools.length === 0 ? (
                <div className="rounded-md border border-dashed border-line bg-mist/60 p-3 text-sm text-coal/70">
                  Nenhuma comunidade cadastrada.
                </div>
              ) : null}

              {data.adminPools.map((pool) => (
                <article
                  key={pool.id}
                  className="grid gap-3 rounded-2xl border border-sky-500/20 bg-white/90 px-4 py-3 shadow-sm transition hover:bg-white md:grid-cols-[1fr_180px] md:items-center"
                >
                  <button
                    type="button"
                    onClick={() =>
                      (document.getElementById(`modal-community-${pool.id}`) as HTMLDialogElement | null)?.showModal()
                    }
                    className="grid gap-1 text-left"
                  >
                    <span className="grid w-full grid-cols-[88px_minmax(240px,1.35fr)_120px_minmax(210px,1fr)_minmax(180px,1fr)] items-center gap-3 text-sm text-ink">
                      <span className="relative flex h-11 w-11 items-center justify-center rounded-md border border-line bg-white text-[0.55rem] font-bold text-coal/45">
                        {pool.logoUrl ? (
                          <img
                            src={pool.logoUrl}
                            alt={pool.name}
                            className="absolute inset-0 h-full w-full rounded-md object-contain"
                            onError={(event) => {
                              event.currentTarget.style.display = "none";
                            }}
                          />
                        ) : null}
                        LOGO
                      </span>

                      <span className="font-bold">{pool.name}</span>

                      <span
                        className="inline-flex min-w-[5.75rem] items-center justify-center rounded-full px-2.5 py-0.5 text-[0.60rem] font-bold uppercase tracking-[0.08em] shadow-sm"
                        style={statusBadgeStyle(pool.status)}
                      >
                        {pool.status || "ABERTO"}
                      </span>

                      <span className="text-xs font-semibold text-coal/65">
                        Financeiro: {pool.pixOwner || "—"}
                      </span>

                      <span className="text-xs font-semibold text-coal/65">
                        PIX: {pool.pixKey || "—"}
                      </span>
                    </span>
                  </button>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        (document.getElementById(`modal-community-${pool.id}`) as HTMLDialogElement | null)?.showModal()
                      }
                      className="inline-flex min-w-[64px] items-center justify-center rounded-xl border border-sky-500/20 bg-white px-3 py-2 text-xs font-bold text-field shadow-sm transition hover:bg-sky-50"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!confirm("Arquivar esta comunidade?")) return;

                        await readApi(
                          await fetch(`/api/admin/pools/${pool.id}`, {
                            method: "PUT",
                            headers: { "content-type": "application/json" },
                            body: JSON.stringify({
                              name: pool.name,
                              logoUrl: pool.logoUrl ?? "",
                              pixKey: pool.pixKey ?? "",
                              pixOwner: pool.pixOwner ?? "",
                              status: "ARQUIVADO"
                            })
                          })
                        );

                        alert("Comunidade arquivada.");
                        window.location.reload();
                      }}
                      className="inline-flex min-w-[86px] items-center justify-center rounded-xl border border-black bg-black px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-neutral-800"
                    >
                      Arquivar
                    </button>
                  </div>

                  <dialog
                    id={`modal-community-${pool.id}`}
                    className="w-[min(92vw,560px)] rounded-xl border border-line bg-white p-0 shadow-panel backdrop:bg-ink/45"
                  >
                    <form
                      className="grid gap-4 p-4"
                      onSubmit={async (event) => {
                        event.preventDefault();

                        const form = event.currentTarget;
                        const formData = new FormData(form);
                        const logoFile = formData.get("logoFile");
                        let logoUrl = String(formData.get("logoUrl") ?? pool.logoUrl ?? "");

                        if (logoFile instanceof File && logoFile.size > 0) {
                          logoUrl = await uploadCommunityLogo(pool.id, logoFile);
                        }

                        await readApi(
                          await fetch(`/api/admin/pools/${pool.id}`, {
                            method: "PUT",
                            headers: { "content-type": "application/json" },
                            body: JSON.stringify({
                              name: String(formData.get("name") ?? ""),
                              logoUrl,
                              pixKey: String(formData.get("pixKey") ?? ""),
                              pixOwner: String(formData.get("pixOwner") ?? ""),
                              status: String(formData.get("status") ?? "ABERTO")
                            })
                          })
                        );

                        alert("Comunidade salva com sucesso.");
                        window.location.reload();
                      }}
                    >
                      <div>
                        <h3 className="text-lg font-bold text-ink">Editar comunidade</h3>
                        <p className="mt-1 text-sm text-coal/65">
                          Nome da bet, logo, financeiro padrão e PIX padrão.
                        </p>
                      </div>

                      <Field label="Nome da bet">
                        <TextInput name="name" defaultValue={pool.name} required />
                      </Field>

                      <Field label="Logo da bet">
                        <input type="hidden" name="logoUrl" defaultValue={pool.logoUrl ?? ""} />
                        <input
                          name="logoFile"
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="mt-2 block w-full rounded-xl border border-sky-500/20 bg-white px-3 py-2 text-sm font-semibold text-coal"
                        />
                      </Field>

                      <Field label="Financeiro padrão">
                        <TextInput name="pixOwner" defaultValue={pool.pixOwner} />
                      </Field>

                      <Field label="PIX padrão">
                        <TextInput name="pixKey" defaultValue={pool.pixKey} />
                      </Field>

                      <Field label="Status">
                        <SelectInput
                          name="status"
                          defaultValue={pool.status ?? "ABERTO"}
                        >
                          <option value="ABERTO">Aberto</option>
                          <option value="FECHADO">Fechado</option>
                          <option value="ARQUIVADO">Arquivado</option>
                        </SelectInput>
                      </Field>

                      <div className="flex flex-wrap justify-between gap-2 border-t border-line pt-3">
                        <button
                          type="button"
                          onClick={async () => {
                            if (!confirm("Excluir esta comunidade?")) return;

                            await readApi(
                              await fetch(`/api/admin/pools/${pool.id}`, {
                                method: "DELETE"
                              })
                            );

                            window.location.reload();
                          }}
                          className="rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm font-bold text-red-700"
                        >
                          Excluir comunidade
                        </button>

                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={(event) =>
                              (event.currentTarget.closest("dialog") as HTMLDialogElement | null)?.close()
                            }
                            className="rounded-md border border-line bg-white px-4 py-2 text-sm font-bold text-coal"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            onClick={async (clickEvent) => {
                              const form = clickEvent.currentTarget.closest("form");
                              if (!form) return;

                              const formData = new FormData(form);
                              const logoFile = formData.get("logoFile");
                              let logoUrl = String(formData.get("logoUrl") ?? pool.logoUrl ?? "");

                              if (logoFile instanceof File && logoFile.size > 0) {
                                logoUrl = await uploadCommunityLogo(pool.id, logoFile);
                              }

                              await readApi(
                                await fetch(`/api/admin/pools/${pool.id}`, {
                                  method: "PUT",
                                  headers: { "content-type": "application/json" },
                                  body: JSON.stringify({
                                    name: String(formData.get("name") ?? ""),
                                    logoUrl,
                                    pixKey: String(formData.get("pixKey") ?? ""),
                                    pixOwner: String(formData.get("pixOwner") ?? ""),
                                    status: String(formData.get("status") ?? "ABERTO")
                                  })
                                })
                              );

                              alert("Comunidade salva com sucesso.");
                              window.location.reload();
                            }}
                            className="rounded-md bg-field px-4 py-2 text-sm font-bold text-white"
                          >
                            Salvar alterações
                          </button>
                        </div>
                      </div>
                    </form>
                  </dialog>
                </article>
              ))}
            </div>

            <dialog
              id="modal-create-community"
              className="w-[min(92vw,560px)] rounded-xl border border-line bg-white p-0 shadow-panel backdrop:bg-ink/45"
            >
              <form
                className="grid gap-4 p-4"
                onSubmit={async (event) => {
                  event.preventDefault();

                  const form = event.currentTarget;
                  const formData = new FormData(form);

                  await readApi(
                    await fetch("/api/admin/pools", {
                      method: "POST",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({
                        name: String(formData.get("name") ?? ""),
                        logoUrl: String(formData.get("logoUrl") ?? ""),
                        pixKey: String(formData.get("pixKey") ?? ""),
                        pixOwner: String(formData.get("pixOwner") ?? ""),
                        status: "ABERTO"
                      })
                    })
                  );

                  alert("Comunidade criada com sucesso.");
                  window.location.reload();
                }}
              >
                <div>
                  <h3 className="text-lg font-bold text-ink">Nova comunidade</h3>
                  <p className="mt-1 text-sm text-coal/65">
                    Cadastre uma bet com financeiro e PIX padrão.
                  </p>
                </div>

                <Field label="Nome da bet">
                  <TextInput name="name" placeholder="Ex.: bet Amigos SóDoidos" required />
                </Field>

                <Field label="Logo da bet">
                  <TextInput name="logoUrl" placeholder="/assets/brand/sua-bet/logo.png" />
                  <input
                    name="logoFile"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="mt-2 block w-full rounded-xl border border-sky-500/20 bg-white px-3 py-2 text-sm font-semibold text-coal"
                  />
                </Field>

                <Field label="Financeiro padrão">
                  <TextInput name="pixOwner" placeholder="Nome do responsável" />
                </Field>

                <Field label="PIX padrão">
                  <TextInput name="pixKey" placeholder="Chave PIX" />
                </Field>

                <div className="flex justify-end gap-2 border-t border-line pt-3">
                  <button
                    type="button"
                    onClick={(event) =>
                      (event.currentTarget.closest("dialog") as HTMLDialogElement | null)?.close()
                    }
                    className="rounded-md border border-line bg-white px-4 py-2 text-sm font-bold text-coal"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={async (clickEvent) => {
                      const form = clickEvent.currentTarget.closest("form");
                      if (!form) return;

                      const formData = new FormData(form);

                      const created = await readApi(
                        await fetch("/api/admin/pools", {
                          method: "POST",
                          headers: { "content-type": "application/json" },
                          body: JSON.stringify({
                            name: String(formData.get("name") ?? ""),
                            logoUrl: String(formData.get("logoUrl") ?? ""),
                            pixKey: String(formData.get("pixKey") ?? ""),
                            pixOwner: String(formData.get("pixOwner") ?? ""),
                            status: "ABERTO"
                          })
                        })
                      ) as { pool?: { id: string } };

                      const logoFile = formData.get("logoFile");
                      const createdPoolId = created.pool?.id;

                      if (createdPoolId && logoFile instanceof File && logoFile.size > 0) {
                        const logoUrl = await uploadCommunityLogo(createdPoolId, logoFile);

                        await readApi(
                          await fetch(`/api/admin/pools/${createdPoolId}`, {
                            method: "PUT",
                            headers: { "content-type": "application/json" },
                            body: JSON.stringify({ logoUrl })
                          })
                        );
                      }

                      alert("Comunidade criada com sucesso.");
                      window.location.reload();
                    }}
                    className="rounded-md bg-field px-4 py-2 text-sm font-bold text-white"
                  >
                    Criar comunidade
                  </button>
                </div>
              </form>
            </dialog>
          </section>
        ) : null}

        {activeSection === "events" ? (
          <section id="admin-eventos" className="rounded-3xl border border-sky-500/20 bg-white/95 p-5 shadow-panel backdrop-blur lg:col-span-2">
            <h2 className="text-xl font-semibold text-ink">Eventos</h2>
            <p className="mt-1 text-sm text-coal/70">
              Crie o evento global e publique nas comunidades com financeiro, PIX, valor e regra específica por comunidade.
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-base font-bold text-ink">Eventos</h3>
              <button
                type="button"
                onClick={() =>
                  (document.getElementById("modal-create-event") as HTMLDialogElement | null)?.showModal()
                }
                className="rounded-md bg-field px-4 py-2 text-sm font-bold text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-panel"
              >
                + Novo evento
              </button>
            </div>

            <div className="mt-3 grid gap-2">
              {adminEvents.length === 0 ? (
                <div className="rounded-md border border-dashed border-line bg-mist/60 p-3 text-sm text-coal/70">
                  Nenhum evento cadastrado.
                </div>
              ) : null}

              {adminEvents.map((event) => {
                const communities =
                  event.eventCommunities
                    ?.map((community) => community.pool?.name)
                    .filter(Boolean) ?? [];

                const rawStatus = event.status || "RASCUNHO";
                const status = communities.length === 0 ? "FECHADO" : rawStatus;

                const statusLabel =
                  status === "ATIVO"
                    ? "Aberto"
                    : status === "EM_ANDAMENTO"
                      ? "Em andamento"
                      : status === "ENCERRADO"
                        ? "Finalizado"
                        : status === "FECHADO"
                          ? "Fechado"
                          : status;

                const statusColor =
                  status === "EM_ANDAMENTO"
                    ? "bg-green-100 text-green-800"
                    : status === "ATIVO"
                      ? "bg-blue-100 text-blue-800"
                      : status === "FECHADO"
                        ? "bg-coal/10 text-coal/70"
                        : status === "ENCERRADO"
                          ? "bg-coal/10 text-coal/70"
                          : "bg-red-100 text-red-800";

                return (
                  <article
                    key={event.id}
                    className="grid gap-2 rounded-lg border border-line bg-mist/40 px-3 py-2 sm:grid-cols-[1fr_auto] sm:items-center"
                  >
                    <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-ink">
                      {event.logoUrl ? (
                        <img
                          src={event.logoUrl}
                          alt={event.name}
                          className="h-10 w-10 rounded-md border border-line bg-white object-contain"
                        />
                      ) : (
                        <span className="flex h-10 w-10 items-center justify-center rounded-md border border-line bg-white text-[0.6rem] font-bold text-coal/50">
                          LOGO
                        </span>
                      )}
                      <span>•</span>
                      <span>{event.name}</span>
                      <span>•</span>
                      <span className={`rounded-full px-2 py-0.5 text-[0.68rem] font-bold uppercase ${statusColor}`}>
                        {statusLabel}
                      </span>
                      <span className="text-xs font-semibold text-coal/60">
                        • {event.category || "Sem categoria"} • {event.type || "Tipo não definido"} • {communities.length} comunidade{communities.length === 1 ? "" : "s"}
                      </span>
                    </div>

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          (document.getElementById(`modal-event-${event.id}`) as HTMLDialogElement | null)?.showModal()
                        }
                        className="rounded-md border border-field/30 bg-white px-3 py-1.5 text-xs font-bold text-field"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!confirm("Excluir este evento?")) return;

                          await readApi(
                            await fetch(`/api/admin/events/${event.id}`, {
                              method: "DELETE"
                            })
                          );

                          window.location.reload();
                        }}
                        className="rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700"
                      >
                        Excluir
                      </button>
                    </div>

                    <dialog
                      id={`modal-event-${event.id}`}
                      className="w-[min(94vw,760px)] rounded-xl border border-line bg-white p-0 shadow-panel backdrop:bg-ink/45"
                    >
                      <form
                        className="grid max-h-[88vh] gap-4 overflow-y-auto p-4"
                        onSubmit={async (submitEvent) => {
                          submitEvent.preventDefault();

                          const form = submitEvent.currentTarget;
                          const formData = new FormData(form);

                          await readApi(
                            await fetch(`/api/admin/events/${event.id}`, {
                              method: "PUT",
                              headers: { "content-type": "application/json" },
                              body: JSON.stringify({
                                name: String(formData.get("eventName") ?? ""),
                                description: String(formData.get("eventDescription") ?? ""),
                                logoUrl: String(formData.get("eventLogoUrl") ?? ""),
                                category: String(formData.get("eventCategory") ?? ""),
                                type: String(formData.get("eventType") ?? ""),
                                startsAt: String(formData.get("eventStartsAt") ?? ""),
                                endsAt: String(formData.get("eventEndsAt") ?? ""),
                                status: String(formData.get("eventStatus") ?? "")
                              })
                            })
                          );

                          window.location.reload();
                        }}
                      >
                        <div>
                          <h3 className="text-lg font-bold text-ink">Editar evento</h3>
                          <p className="mt-1 text-sm text-coal/65">
                            Edite os dados globais do evento. Comunidades e regras específicas ficam na próxima etapa.
                          </p>
                        </div>

                        <div className="grid gap-3 md:grid-cols-2">
                          <div className="rounded-lg border border-line bg-white/90 p-3 md:row-span-2">
                            <span className="text-sm font-bold text-ink">Logo do evento</span>
                            <div className="mt-3 flex min-h-[8rem] items-center justify-center rounded-md border border-dashed border-line bg-mist/70 text-center text-xs font-semibold text-coal/55">
                              LOGO
                            </div>
                            <TextInput
                              name="eventLogoUrl"
                              defaultValue={event.logoUrl ?? ""}
                              placeholder="/assets/events/world-cup-2026.png"
                            />
                          </div>

                          <Field label="Nome do evento">
                            <TextInput name="eventName" defaultValue={event.name} required />
                          </Field>

                          <Field label="Categoria">
                            <SelectInput name="eventCategory" defaultValue={event.category || "ESPORTE"}>
                              <option value="ESPORTE">Esporte</option>
                              <option value="POLITICA">Política</option>
                              <option value="PREDICAO">Predição</option>
                              <option value="ENTRETENIMENTO">Entretenimento</option>
                              <option value="ECONOMIA">Economia</option>
                            </SelectInput>
                          </Field>

                          <Field label="Tipo">
                            <SelectInput name="eventType" defaultValue={event.type || "Futebol"}>
                              <option value="Futebol">Futebol</option>
                              <option value="F1">F1</option>
                              <option value="Tênis">Tênis</option>
                              <option value="Vôlei">Vôlei</option>
                              <option value="Atletismo">Atletismo</option>
                              <option value="Eleições">Eleições</option>
                              <option value="Variados">Variados</option>
                              <option value="Predição manual">Predição manual</option>
                            </SelectInput>
                          </Field>

                          <Field label="Status">
                            <SelectInput name="eventStatus" defaultValue={event.status || "ATIVO"}>
                              <option value="RASCUNHO">Rascunho</option>
                              <option value="ATIVO">Aberto</option>
                              <option value="EM_ANDAMENTO">Em andamento</option>
                              <option value="ENCERRADO">Finalizado</option>
                              <option value="ARQUIVADO">Arquivado</option>
                            </SelectInput>
                          </Field>

                          <Field label="Data inicial">
                            <TextInput name="eventStartsAt" type="date" defaultValue={event.startsAt?.slice(0, 10) ?? ""} />
                          </Field>

                          <Field label="Data final">
                            <TextInput name="eventEndsAt" type="date" defaultValue={event.endsAt?.slice(0, 10) ?? ""} />
                          </Field>

                          <Field label="Descrição" asLabel={false}>
                            <textarea
                              name="eventDescription"
                              defaultValue={event.description ?? ""}
                              className="min-h-[72px] rounded-md border border-line px-3 py-2 text-sm font-normal text-ink outline-none transition focus:border-field focus:ring-2 focus:ring-field/15 md:col-span-2"
                            />
                          </Field>
                        </div>

                        <div className="flex justify-end gap-2 border-t border-line pt-3">
                          <button
                            type="button"
                            onClick={(clickEvent) =>
                              (clickEvent.currentTarget.closest("dialog") as HTMLDialogElement | null)?.close()
                            }
                            className="rounded-md border border-line bg-white px-4 py-2 text-sm font-bold text-coal"
                          >
                            Cancelar
                          </button>
                          <button type="submit" className="rounded-md bg-field px-4 py-2 text-sm font-bold text-white">
                            Salvar alterações
                          </button>
                        </div>
                      </form>
                    </dialog>
                  </article>
                );
              })}
            </div>

            <dialog
              id="modal-create-event"
              className="w-[min(94vw,860px)] rounded-xl border border-line bg-white p-0 shadow-panel backdrop:bg-ink/45"
            >
              <form
                id="admin-eventos-form"
                className="max-h-[88vh] overflow-y-auto p-4 grid gap-5"
              onSubmit={async (event) => {
                event.preventDefault();

                const form = event.currentTarget;
                const formData = new FormData(form);

                const communities = data.adminPools.map((pool) => ({
                  poolId: pool.id,
                  enabled: formData.get(`eventCommunity:${pool.id}`) === "on",
                  financialOwnerName: String(formData.get(`eventFinancialOwner:${pool.id}`) ?? ""),
                  pixKey: String(formData.get(`eventPixKey:${pool.id}`) ?? ""),
                  defaultEntryFee: String(formData.get(`eventEntryFee:${pool.id}`) ?? ""),
                  defaultPrizeRule: String(formData.get(`eventCommunityRule:${pool.id}`) ?? "")
                }));

                await readApi(
                  await fetch("/api/admin/events", {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({
                      name: String(formData.get("eventName") ?? ""),
                      description: String(formData.get("eventDescription") ?? ""),
                      logoUrl: String(formData.get("eventLogoUrl") ?? ""),
                      category: String(formData.get("eventCategory") ?? "ESPORTE"),
                      type: String(formData.get("eventType") ?? ""),
                      startsAt: String(formData.get("eventStartsAt") ?? ""),
                      endsAt: String(formData.get("eventEndsAt") ?? ""),
                      status: String(formData.get("eventStatus") ?? "ATIVO"),
                      apiProvider: String(formData.get("eventApiProvider") ?? ""),
                      apiLeagueId: String(formData.get("eventApiLeagueId") ?? ""),
                      apiSeason: String(formData.get("eventApiSeason") ?? ""),
                      defaultPrizeRule: String(formData.get("eventDefaultRule") ?? ""),
                      communities
                    })
                  })
                );

                form.reset();
                window.location.reload();
              }}
            >
              <div className="rounded-lg border border-line bg-mist/40 p-4">
                <h3 className="text-base font-bold text-ink">Evento global</h3>

                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  <div className="rounded-lg border border-line bg-white/90 p-3 md:row-span-2">
                    <span className="text-sm font-bold text-ink">Logo do evento</span>
                    <div className="mt-3 flex min-h-[9rem] items-center justify-center rounded-md border border-dashed border-line bg-mist/70 text-center text-xs font-semibold text-coal/55">
                      Carregar logo/banner do evento
                    </div>
                    <TextInput name="eventLogoUrl" placeholder="/assets/events/world-cup-2026.png" />
                  </div>

                  <Field label="Nome do evento">
                    <TextInput name="eventName" placeholder="Ex.: World Cup 2026" required />
                  </Field>

                  <Field label="Categoria">
                    <SelectInput name="eventCategory" defaultValue="ESPORTE">
                      <option value="ESPORTE">Esporte</option>
                      <option value="POLITICA">Política</option>
                      <option value="PREDICAO">Predição</option>
                      <option value="ENTRETENIMENTO">Entretenimento</option>
                      <option value="ECONOMIA">Economia</option>
                    </SelectInput>
                  </Field>

                  <Field label="Tipo">
                    <SelectInput name="eventType" defaultValue="Futebol">
                      <option value="Futebol">Futebol</option>
                      <option value="F1">F1</option>
                      <option value="Tênis">Tênis</option>
                      <option value="Vôlei">Vôlei</option>
                      <option value="Atletismo">Atletismo</option>
                      <option value="Eleições">Eleições</option>
                      <option value="Variados">Variados</option>
                      <option value="Predição manual">Predição manual</option>
                    </SelectInput>
                  </Field>

                  <Field label="Data inicial">
                    <TextInput name="eventStartsAt" type="date" />
                  </Field>

                  <Field label="Data final">
                    <TextInput name="eventEndsAt" type="date" />
                  </Field>

                  <Field label="Status">
                    <SelectInput name="eventStatus" defaultValue="ATIVO">
                      <option value="ATIVO">Ativo</option>
                      <option value="RASCUNHO">Rascunho</option>
                      <option value="ENCERRADO">Encerrado</option>
                    </SelectInput>
                  </Field>

                  <Field label="Tipo de integração/API">
                    <SelectInput name="eventApiProvider" defaultValue="MANUAL">
                      <option value="MANUAL">Manual</option>
                      <option value="API_FOOTBALL">API-Football</option>
                      <option value="TENNIS">Tênis / futura API</option>
                      <option value="F1">Fórmula 1 / futura API</option>
                      <option value="CUSTOM">Custom</option>
                    </SelectInput>
                  </Field>

                  <Field label="League ID / competição externa">
                    <TextInput name="eventApiLeagueId" placeholder="Ex.: 1, 4, 71..." />
                  </Field>

                  <Field label="Temporada/API season">
                    <TextInput name="eventApiSeason" placeholder="Ex.: 2026" />
                  </Field>

                  <Field label="Descrição" asLabel={false}>
                    <textarea
                      name="eventDescription"
                      className="min-h-[72px] rounded-md border border-line px-3 py-2 text-sm font-normal text-ink outline-none transition focus:border-field focus:ring-2 focus:ring-field/15 md:col-span-2"
                      placeholder="Descrição interna do evento."
                    />
                  </Field>

                  <Field label="Regra padrão para todas as comunidades" asLabel={false}>
                    <textarea
                      name="eventDefaultRule"
                      className="min-h-[88px] rounded-md border border-line px-3 py-2 text-sm font-normal text-ink outline-none transition focus:border-field focus:ring-2 focus:ring-field/15 md:col-span-2"
                      placeholder="Ex.: Placar final inclui tempo normal + prorrogação quando aplicável."
                    />
                  </Field>
                </div>
              </div>

              <div className="rounded-lg border border-line bg-white p-4">
                <h3 className="text-base font-bold text-ink">Publicar em comunidades</h3>
                <p className="mt-1 text-sm text-coal/70">
                  Cada comunidade pode ter valor, PIX, responsável financeiro e regra específica.
                </p>

                <div className="mt-4 grid gap-4">
                  {data.adminPools.map((pool) => (
                    <details key={pool.id} className="rounded-lg border border-sky-500/30 bg-mist/40 p-4">
                      <summary className="cursor-pointer text-sm font-bold text-ink">
                        <label className="inline-flex items-center gap-2">
                          <input
                            name={`eventCommunity:${pool.id}`}
                            type="checkbox"
                            className="h-4 w-4 accent-field"
                          />
                          Publicar em {pool.name}
                        </label>
                      </summary>

                      <div className="mt-4 grid gap-3 md:grid-cols-2">
                        <div className="rounded-md border border-line bg-white/70 p-3">
                          <div className="text-xs font-bold uppercase text-coal/45">
                            Financeiro herdado da bet
                          </div>
                          <div className="mt-1 text-sm font-semibold text-coal/55">
                            {pool.pixOwner || "Não informado"}
                          </div>
                          <label className="mt-3 flex items-center gap-2 text-xs font-bold text-field">
                            <input
                              type="checkbox"
                              className="peer h-4 w-4 accent-field"
                            />
                            Personalizar financeiro neste evento
                            <span className="hidden peer-checked:block" />
                          </label>
                          <div className="mt-3 hidden peer-checked:block">
                            <TextInput
                              name={`eventFinancialOwner:${pool.id}`}
                              placeholder="Responsável financeiro do evento"
                            />
                          </div>
                        </div>

                        <div className="rounded-md border border-line bg-white/70 p-3">
                          <div className="text-xs font-bold uppercase text-coal/45">
                            PIX herdado da bet
                          </div>
                          <div className="mt-1 text-sm font-semibold text-coal/55">
                            {pool.pixKey || "Não informado"}
                          </div>
                          <label className="mt-3 flex items-center gap-2 text-xs font-bold text-field">
                            <input
                              type="checkbox"
                              className="peer h-4 w-4 accent-field"
                            />
                            Personalizar PIX neste evento
                          </label>
                          <div className="mt-3 hidden peer-checked:block">
                            <TextInput
                              name={`eventPixKey:${pool.id}`}
                              placeholder="PIX específico do evento"
                            />
                          </div>
                        </div>

                        <Field label="Valor padrão do evento">
                          <TextInput
                            name={`eventEntryFee:${pool.id}`}
                            placeholder="Ex.: 40,00"
                            inputMode="decimal"
                          />
                        </Field>

                        <Field label="Regra específica opcional" asLabel={false}>
                          <textarea
                            name={`eventCommunityRule:${pool.id}`}
                            className="min-h-[72px] rounded-md border border-line px-3 py-2 text-sm font-normal text-ink outline-none transition focus:border-field focus:ring-2 focus:ring-field/15"
                            placeholder="Se vazio, usa a regra padrão do evento."
                          />
                        </Field>
                      </div>
                    </details>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={isBusy}
                className="w-fit rounded-md bg-field px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-panel disabled:cursor-not-allowed disabled:bg-coal/30"
              >
                Criar evento
              </button>
            </form>
            </dialog>
          </section>
        ) : null}

        {activeSection === "contestTypes" ? (
          <section id="admin-tipos-disputa" className="rounded-3xl border border-sky-500/20 bg-white/95 p-5 shadow-panel backdrop-blur lg:col-span-2">
            <h2 className="text-xl font-semibold text-ink">Tipos de disputa</h2>
            <p className="mt-1 text-sm text-coal/70">
              Cada tipo define quais campos a Disputa deve exibir. A edição manual sempre continua disponível, mesmo com API ligada.
            </p>

            <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {[
                ["Futebol", "Mandante, visitante, placar, fixture ID, liga e temporada.", "API-Football"],
                ["Vôlei", "Time A, time B, sets, competição e rodada.", "Manual / futura API"],
                ["Tênis", "Jogador A, jogador B, torneio, fase e melhor de sets.", "Manual / futura API"],
                ["F1", "Corrida, circuito, piloto/equipe, posição e volta.", "Manual / futura API"],
                ["Atletismo", "Modalidade, atleta(s), tempo, distância ou pontos.", "Manual"],
                ["Política", "Pergunta, opções, data limite e fonte oficial.", "Manual"],
                ["Predição manual", "Pergunta livre, opções e regra de apuração.", "Manual"]
              ].map(([name, fields, api]) => (
                <article key={name} className="rounded-lg border border-sky-500/30 bg-mist/40 p-3">
                  <h3 className="text-sm font-bold text-ink">{name}</h3>
                  <p className="mt-2 text-xs font-semibold leading-relaxed text-coal/70">
                    {fields}
                  </p>
                  <div className="mt-3 rounded-md bg-white/80 px-2 py-1 text-xs font-bold text-field">
                    API: {api}
                  </div>
                </article>
              ))}
            </div>

            <div className="mt-5 rounded-md border border-dashed border-line bg-white/80 p-3 text-sm text-coal/70">
              Próximo passo: transformar estes modelos em configuração persistida e fazer o formulário de Disputas mudar conforme o tipo escolhido.
            </div>
          </section>
        ) : null}

        {activeSection === "archived" ? (
          <section id="admin-arquivados" className="rounded-3xl border border-sky-500/20 bg-white/95 p-5 shadow-panel backdrop-blur lg:col-span-2">
            <h2 className="text-xl font-semibold text-ink">Itens arquivados</h2>
            <p className="mt-1 text-sm text-coal/70">
              Itens arquivados não aparecem para usuários nem nas listas principais. Eles poderão ser reabertos futuramente.
            </p>

            <div className="mt-5 grid gap-3">
              <div className="rounded-lg border border-line bg-mist/40 p-3">
                <h3 className="text-sm font-bold text-ink">Comunidades arquivadas</h3>
                <div className="mt-3 grid gap-2">
                  {data.adminPools.filter((pool) => pool.status === "ARQUIVADO").length === 0 ? (
                    <p className="text-sm font-semibold text-coal/60">Nenhuma comunidade arquivada.</p>
                  ) : null}

                  {data.adminPools
                    .filter((pool) => pool.status === "ARQUIVADO")
                    .map((pool) => (
                      <article
                        key={pool.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-white px-3 py-2"
                      >
                        <span className="text-sm font-bold text-ink">{pool.name}</span>
                        <span className="rounded-full bg-black px-2 py-0.5 text-[0.68rem] font-bold uppercase text-white">
                          ARQUIVADO
                        </span>
                      </article>
                    ))}
                </div>
              </div>

              <div className="rounded-lg border border-line bg-mist/40 p-3">
                <h3 className="text-sm font-bold text-ink">Eventos arquivados</h3>
                <p className="mt-3 text-sm font-semibold text-coal/60">
                  A listagem de eventos arquivados será conectada na próxima etapa.
                </p>
              </div>

              <div className="rounded-lg border border-line bg-mist/40 p-3">
                <h3 className="text-sm font-bold text-ink">Disputas arquivadas</h3>
                <p className="mt-3 text-sm font-semibold text-coal/60">
                  A listagem de disputas arquivadas será conectada na próxima etapa.
                </p>
              </div>
            </div>
          </section>
        ) : null}

        {activeSection === "api" ? (
        <section id="admin-api" className="rounded-3xl border border-sky-500/20 bg-white/95 p-5 shadow-panel backdrop-blur lg:col-span-2">
          <h2 className="text-xl font-semibold text-ink">API-Football</h2>
          <p className="mt-1 text-sm text-coal/70">
            A chave fica salva no MVP local. Em produção, use backend/serverless
            para proteger a chave.
          </p>

          <form onSubmit={saveApiKey} className="mt-5 grid gap-3">
            <Field label="API Key API-Football">
              <TextInput
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                placeholder={
                  data.apiFootballKeyConfigured
                    ? "API Key já salva. Digite outra para substituir."
                    : "Cole a chave da API-Sports"
                }
                type="password"
              />
            </Field>
            <button
              disabled={isBusy || !apiKey.trim()}
              className="h-11 rounded-md bg-field px-4 text-sm font-semibold text-white transition hover:bg-field/90 disabled:bg-coal/30"
            >
              Salvar API Key
            </button>
          </form>

          <div className="mt-4 rounded-md border border-field/15 bg-field/5 p-3 text-sm">
            <p className="font-semibold text-ink">
              Status:{" "}
              {data.apiFootballKeyConfigured
                ? "API Key configurada"
                : "API Key pendente"}
            </p>
            <p className="mt-1 text-coal/70">
              A atualização automática consulta apenas jogos com Fixture ID e
              começa somente no horário cadastrado do jogo.
            </p>
          </div>

          <details className="mt-4 rounded-md border border-line bg-white p-3">
            <summary className="cursor-pointer text-sm font-semibold text-ink">
              Buscar League ID / campeonato na API-Football
            </summary>
            <p className="mt-2 text-sm text-coal/70">
              Busque ligas e campeonatos para copiar o ID numérico usado em
              fixtures. Ex.: search=World Cup, country=World ou season=2026.
            </p>
            <form onSubmit={handleSearchLeagues} className="mt-4 grid gap-3 md:grid-cols-4">
              <Field label="Nome">
                <TextInput name="search" placeholder="World Cup" />
              </Field>
              <Field label="País">
                <TextInput name="country" placeholder="World" />
              </Field>
              <Field label="Season">
                <TextInput name="season" inputMode="numeric" placeholder="2026" />
              </Field>
              <label className="flex items-center gap-2 self-end text-sm font-semibold text-coal">
                <input
                  name="current"
                  type="checkbox"
                  className="h-4 w-4 accent-field"
                />
                Apenas atual
              </label>
              <button
                disabled={isBusy || !data.apiFootballKeyConfigured}
                className="h-11 rounded-md bg-ink px-4 text-sm font-semibold text-white transition hover:bg-ink/90 disabled:bg-coal/30 md:col-span-4"
              >
                Buscar ligas/campeonatos
              </button>
            </form>

            {leagueCandidates.length > 0 ? (
              <div className="mt-4 grid gap-2">
                {leagueCandidates.map((league) => (
                  <div
                    key={`${league.id}-${league.season ?? "season"}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-mist/60 p-3 text-sm"
                  >
                    <div>
                      <p className="font-semibold text-ink">
                        {league.name}
                        {league.type ? ` · ${league.type}` : ""}
                      </p>
                      <p className="mt-1 text-xs font-semibold text-coal/60">
                        League ID {league.id}
                        {league.country ? ` · ${league.country}` : ""}
                        {league.season ? ` · season ${league.season}` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard.writeText(String(league.id))}
                      className="h-9 rounded-md border border-line bg-white px-3 text-xs font-semibold text-ink transition hover:border-field hover:text-field"
                    >
                      Copiar ID
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
          </details>

          <details className="mt-4 rounded-md border border-line bg-white p-3">
            <summary className="cursor-pointer text-sm font-semibold text-ink">
              Buscar Team ID na API-Football
            </summary>
            <p className="mt-2 text-sm text-coal/70">
              Use o endpoint Teams para localizar IDs numéricos antes de buscar
              fixtures. Ex.: search=Brazil, country=Brazil ou code=BRA.
            </p>
            <form onSubmit={handleSearchTeams} className="mt-4 grid gap-3 md:grid-cols-3">
              <Field label="Nome">
                <TextInput name="search" placeholder="Brazil" />
              </Field>
              <Field label="País">
                <TextInput name="country" placeholder="Brazil" />
              </Field>
              <Field label="Código">
                <TextInput name="code" placeholder="BRA" />
              </Field>
              <button
                disabled={isBusy || !data.apiFootballKeyConfigured}
                className="h-11 rounded-md bg-ink px-4 text-sm font-semibold text-white transition hover:bg-ink/90 disabled:bg-coal/30 md:col-span-3"
              >
                Buscar times
              </button>
            </form>

            {teamCandidates.length > 0 ? (
              <div className="mt-4 grid gap-2">
                {teamCandidates.map((team) => (
                  <div
                    key={team.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-mist/60 p-3 text-sm"
                  >
                    <div>
                      <p className="font-semibold text-ink">
                        {team.name} {team.code ? `· ${team.code}` : ""}
                      </p>
                      <p className="mt-1 text-xs font-semibold text-coal/60">
                        Team ID {team.id}
                        {team.country ? ` · ${team.country}` : ""}
                        {team.national ? " · seleção" : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard.writeText(String(team.id))}
                      className="h-9 rounded-md border border-line bg-white px-3 text-xs font-semibold text-ink transition hover:border-field hover:text-field"
                    >
                      Copiar ID
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
          </details>

          <details className="mt-4 rounded-md border border-line bg-white p-3">
            <summary className="cursor-pointer text-sm font-semibold text-ink">
              Buscar jogos na API-Football
            </summary>
            <p className="mt-2 text-sm text-coal/70">
              Use IDs numéricos da API-Football. O erro do tutorial ocorre
              quando se usa texto como league=World Cup 2026 ou team=BRAZIL.
            </p>
            <form onSubmit={handleSearchFixtures} className="mt-4 grid gap-3 md:grid-cols-2">
              <Field label="Comunidade onde a disputa será criada">
                <SelectInput
                  value={fixturePoolId}
                  onChange={(event) => setFixturePoolId(event.target.value)}
                  required
                >
                  {data.adminPools.length === 0 ? (
                    <option value="">Cadastre um bolão primeiro</option>
                  ) : null}
                  {data.adminPools.map((pool) => (
                    <option key={pool.id} value={pool.id}>
                      {pool.name}
                    </option>
                  ))}
                </SelectInput>
              </Field>
              <Field label="Valor por palpite">
                <TextInput
                  value={fixtureValue}
                  onChange={(event) => setFixtureValue(event.target.value)}
                  inputMode="decimal"
                  placeholder="20,00"
                />
              </Field>
              <Field label="League ID">
                <TextInput
                  name="leagueId"
                  inputMode="numeric"
                  placeholder="Ex.: 1"
                  required
                />
              </Field>
              <Field label="Season">
                <TextInput
                  name="season"
                  inputMode="numeric"
                  placeholder="2026"
                  defaultValue="2026"
                  required
                />
              </Field>
              <Field label="Team ID do Brasil">
                <TextInput
                  name="teamId"
                  inputMode="numeric"
                  placeholder="Ex.: ID numérico do Brasil"
                  required
                />
              </Field>
              <Field label="Data da disputa">
                <TextInput name="date" type="date" />
              </Field>
              <button
                disabled={isBusy || !data.apiFootballKeyConfigured}
                className="h-11 rounded-md bg-ink px-4 text-sm font-semibold text-white transition hover:bg-ink/90 disabled:bg-coal/30 md:col-span-2"
              >
                Buscar jogos
              </button>
            </form>

            {fixtureCandidates.length > 0 ? (
              <div className="mt-4 grid gap-2">
                {fixtureCandidates.map((fixture) => (
                  <div
                    key={fixture.fixtureId}
                    className="rounded-md border border-line bg-mist/60 p-3 text-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-ink">
                          Brasil x {fixture.opponent}
                        </p>
                        <p className="mt-1 text-coal/70">
                          {fixture.homeName} x {fixture.awayName} ·{" "}
                          {formatDateTime(fixture.kickoffAt)}
                        </p>
                        <p className="mt-1 text-xs font-semibold text-coal/60">
                          Fixture {fixture.fixtureId} · {fixture.round} ·{" "}
                          {fixture.statusLong ?? fixture.statusShort ?? "sem status"}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isBusy || !fixturePoolId}
                        onClick={() => createGameFromFixture(fixture)}
                        className="h-9 rounded-md bg-field px-3 text-xs font-semibold text-white transition hover:bg-field/90 disabled:bg-coal/30"
                      >
                        Cadastrar esta disputa
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </details>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={autoUpdateEnabled}
              onClick={startAutoUpdate}
              className="h-10 rounded-md border border-field/30 bg-field/5 px-4 text-sm font-semibold text-field transition hover:bg-field/10 disabled:text-coal/35"
            >
              Ativar atualização automática
            </button>
            <button
              type="button"
              disabled={!autoUpdateEnabled}
              onClick={stopAutoUpdate}
              className="h-10 rounded-md border border-line bg-white px-4 text-sm font-semibold text-ink transition hover:border-sky-500/35 disabled:text-coal/35"
            >
              Desativar atualização automática
            </button>
          </div>
        </section>
        ) : null}

        {activeSection === "whatsapp" ? (
        <section id="admin-whatsapp" className="rounded-3xl border border-sky-500/20 bg-white/95 p-5 shadow-panel backdrop-blur lg:col-span-2">
          <h2 className="text-xl font-semibold text-ink">
            WhatsApp / Evolution API
          </h2>
          <p className="mt-1 text-sm text-coal/70">
            Envia avisos de novo palpite, edição, exclusão e novo jogo. O
            envio não bloqueia o salvamento se a API falhar.
          </p>
          <p className="mt-3 rounded-md border border-sky-500/35/30 bg-sky-50 px-3 py-2 text-sm font-semibold text-ink">
            MVP local: a chave fica salva no banco do projeto. Em produção, o
            envio deve passar por backend ou serverless function para proteger
            a API Key.
          </p>

          <form
            onSubmit={saveWhatsappSettings}
            className="mt-5 grid gap-3 md:grid-cols-2"
          >
            <Field label="URL base da Evolution API">
              <TextInput
                value={whatsappConfig.baseUrl}
                onChange={(event) =>
                  setWhatsappConfig((current) => ({
                    ...current,
                    baseUrl: event.target.value
                  }))
                }
                placeholder="https://sua-evolution-api.com"
              />
            </Field>
            <Field label="Instance Name">
              <TextInput
                value={whatsappConfig.instanceName}
                onChange={(event) =>
                  setWhatsappConfig((current) => ({
                    ...current,
                    instanceName: event.target.value
                  }))
                }
                placeholder="minha-instancia"
              />
            </Field>
            <Field label="API Key">
              <TextInput
                value={whatsappConfig.apiKey}
                onChange={(event) =>
                  setWhatsappConfig((current) => ({
                    ...current,
                    apiKey: event.target.value
                  }))
                }
                type="password"
                placeholder={
                  whatsappConfig.apiKeyConfigured
                    ? "API Key já salva. Digite outra para substituir."
                    : "Cole a API Key da Evolution API"
                }
              />
            </Field>
            <Field label="URL do site do bolão">
              <TextInput
                value={whatsappConfig.siteUrl}
                onChange={(event) =>
                  setWhatsappConfig((current) => ({
                    ...current,
                    siteUrl: event.target.value
                  }))
                }
                placeholder="https://bolao.flow-profit.com"
              />
            </Field>
            <Field label="Número de teste" asLabel={false}>
              <WhatsappInput
                value={whatsappConfig.testNumber}
                onValueChange={(testNumber) =>
                  setWhatsappConfig((current) => ({
                    ...current,
                    testNumber
                  }))
                }
              />
            </Field>
            <Field label="Mensagem de teste">
              <TextInput
                value={whatsappConfig.testMessage}
                onChange={(event) =>
                  setWhatsappConfig((current) => ({
                    ...current,
                    testMessage: event.target.value
                  }))
                }
                placeholder="Teste do Bolão Copa 2026"
              />
            </Field>
            <div className="flex flex-wrap gap-2 md:col-span-2">
              <button
                disabled={isBusy}
                className="h-11 rounded-md bg-field px-4 text-sm font-semibold text-white transition hover:bg-field/90 disabled:bg-coal/30"
              >
                Salvar configuração
              </button>
              <button
                type="button"
                disabled={isBusy || !data.whatsappConfigured}
                onClick={testWhatsappSettings}
                className="h-11 rounded-md border border-field/30 bg-field/5 px-4 text-sm font-semibold text-field transition hover:bg-field/10 disabled:text-coal/35"
              >
                Testar envio
              </button>
            </div>
          </form>

          <div className="mt-4 rounded-md border border-line bg-mist/60 p-3 text-sm">
            <p className="font-semibold text-ink">
              Status:{" "}
              {data.whatsappConfigured
                ? "Evolution API configurada"
                : "Evolution API pendente"}
            </p>
            <p className="mt-1 text-coal/70">
              Telefones são enviados em formato internacional sem espaços nem
              pontuação. Ex.: +55 (91) 98258-5313 vira 5591982585313.
            </p>
          </div>

          <div className="mt-4 rounded-md border border-line bg-white p-3 text-sm shadow-sm">
            <h3 className="font-semibold text-ink">
              Identidade oficial no WhatsApp
            </h3>
            <ul className="mt-3 space-y-2 text-coal/75">
              <li>Configure o número oficial como WhatsApp Business.</li>
              <li>
                Nome comercial recomendado:{" "}
                <span className="font-semibold text-ink">
                  bet Barão by d. Rosa
                </span>
                .
              </li>
              <li>Use a logo dourada oficial com o B como foto de perfil.</li>
              <li>
                Alguns usuários ainda podem ver o telefone se não salvarem o
                contato ou se a conta ainda não for reconhecida pelo
                WhatsApp/Meta.
              </li>
              <li>
                Peça aos participantes para salvar o contato como{" "}
                <span className="font-semibold text-ink">
                  bet Barão by d. Rosa
                </span>
                .
              </li>
            </ul>
            <p className="mt-3 rounded-md border border-sky-500/35/30 bg-sky-50 px-3 py-2 text-xs font-semibold text-ink">
              O app não consegue forçar o WhatsApp a esconder o número. Isso
              depende do WhatsApp Business, do contato salvo e das regras da
              Meta.
            </p>
          </div>

          <div className="mt-4 rounded-md border border-line bg-field/5 p-3 text-sm">
            <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <div>
                <h3 className="font-semibold text-ink">
                  Manager da Evolution API
                </h3>
                <p className="mt-1 text-coal/70">
                  Use o Manager para acompanhar a instância, gerar QR Code,
                  reconectar o WhatsApp e trocar o número vinculado à instância.
                </p>
              </div>

              {evolutionManagerUrl(whatsappConfig.baseUrl) ? (
                <a
                  href={evolutionManagerUrl(whatsappConfig.baseUrl)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 shrink-0 items-center justify-center rounded-md border border-field/30 bg-field/5 px-4 text-sm font-semibold text-field transition hover:bg-field/10"
                >
                  Abrir Evolution Manager
                </a>
              ) : (
                <span className="inline-flex min-h-10 shrink-0 items-center rounded-md border border-sky-500/35/40 bg-sky-50 px-4 text-sm font-semibold text-ink">
                  Informe a URL base da Evolution API para abrir o Manager.
                </span>
              )}
            </div>

            <details className="mt-4 rounded-md border border-line bg-mist/60 p-3">
              <summary className="cursor-pointer font-semibold text-ink">
                Como trocar o número / gerar novo QR Code
              </summary>
              <ol className="mt-3 list-decimal space-y-1 pl-5 text-coal/75">
                <li>Abra o Evolution Manager.</li>
                <li>Entre na instância configurada no campo Instance Name.</li>
                <li>Desconecte o WhatsApp atual se ele estiver conectado.</li>
                <li>Gere um novo QR Code para a mesma instância.</li>
                <li>
                  No celular novo, abra WhatsApp &gt; Configurações &gt;
                  Dispositivos conectados &gt; Conectar dispositivo.
                </li>
                <li>Escaneie o novo QR Code.</li>
                <li>Volte aqui e clique em Testar envio.</li>
              </ol>
              <p className="mt-3 rounded-md border border-line bg-white px-3 py-2 text-xs font-semibold text-coal/70">
                A instância usada pelo bolão é a do campo Instance Name. Hoje,
                em produção, usamos bolao.
              </p>
            </details>
          </div>
        </section>
        ) : null}

        {activeSection === "games" ? (
        <section id="admin-jogos" className="rounded-3xl border border-sky-500/20 bg-white/95 p-5 shadow-panel backdrop-blur lg:col-span-2">
          <div className="flex flex-col gap-1">
            <h2 className="text-xl font-semibold text-ink">Disputas</h2>
            <p className="text-sm text-coal/70">
              Editar dados, inserir placar real e finalizar manualmente.
            </p>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={openGameModal}
            className="mt-5 h-11 rounded-md bg-field px-4 text-sm font-semibold text-white transition hover:bg-field/90 disabled:bg-coal/30"
          >
            Cadastrar disputa
          </button>

          <div className="mt-5 grid gap-4">
            {data.adminGames.length === 0 ? (
              <div className="rounded-md border border-line bg-mist/70 p-3 text-sm text-coal/70">
                Nenhum jogo cadastrado.
              </div>
            ) : null}
            {data.adminGames.map((game) => (
              <details
                key={game.id}
                className="rounded-md border border-line bg-white p-4"
              >
                <summary className="cursor-pointer list-none">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-ink">
                        🇧🇷 Brasil x {game.opponentFlag} {game.opponent}
                      </p>
                      <p className="mt-1 text-xs font-semibold text-coal/60">
                        {game.poolName ?? "Sem bolão"} · {game.phase}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                      <span className="rounded-md bg-ink px-2.5 py-1 text-white">
                        {game.scoreLabel}
                      </span>
                      <span className="rounded-md bg-mist px-2.5 py-1 text-coal">
                        {game.statusLabel}
                      </span>
                      <span className="rounded-md bg-field/10 px-2.5 py-1 text-field">
                        {game.prizeAmountFormatted}
                      </span>
                    </div>
                  </div>
                </summary>
              <form
                onSubmit={(event) => handleUpdateGame(event, game.id)}
                className="mt-4"
              >
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="rounded-md border border-sky-500/35/40 bg-sky-50 p-3 text-sm font-semibold text-ink md:col-span-2">
                Nova arquitetura: a Disputa deve herdar padrões do Evento. Valor, PIX, financeiro e regras por comunidade serão personalizados apenas quando necessário.
              </div>

              <Field label="Comunidade temporária">
                    <SelectInput name="poolId" defaultValue={game.poolId ?? ""}>
                      <option value="">Sem bolão</option>
                      {data.adminPools.map((pool) => (
                        <option key={pool.id} value={pool.id}>
                          {pool.name}
                        </option>
                      ))}
                    </SelectInput>
                  </Field>
                  <OpponentField defaultValue={game.opponent} />
                  <Field label="Fase">
                    <TextInput name="phase" defaultValue={game.phase} required />
                  </Field>
                  <Field label="Data/hora">
                    <TextInput
                      name="kickoffAt"
                      type="datetime-local"
                      defaultValue={toDateTimeLocal(game.kickoffAt)}
                      required
                    />
                  </Field>
                  <Field label="Valor temporário">
                    <TextInput
                      name="valorBolao"
                      defaultValue={formatDecimalInput(game.valorBolao)}
                      inputMode="decimal"
                    />
                  </Field>
                  <Field label="Fixture/API ID">
                    <TextInput
                      name="apiFootballFixtureId"
                      defaultValue={game.apiFootballFixtureId ?? ""}
                      placeholder="Ex.: 1234567"
                      inputMode="numeric"
                    />
                  </Field>
                  <Field label="Regra para os palpiteiros">
                    <TextInput
                      name="predictionRule"
                      defaultValue={displayPredictionRule(game.predictionRule)}
                      required
                    />
                  </Field>
                  <Field label="Status">
                    <SelectInput name="status" defaultValue={statusForForm(game.status)}>
                      <option value="ABERTO">Aberto</option>
                      <option value="ENCERRADO">Finalizado</option>
                    </SelectInput>
                  </Field>
                </div>

                <div className="mt-3">
                  <ScoreFields game={game} />
                </div>

                <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <label className="flex items-center gap-2 text-sm font-semibold text-coal">
                    <input
                      name="hidePredictionsUntilLocked"
                      type="checkbox"
                      defaultChecked={game.hidePredictionsUntilLocked}
                      className="h-4 w-4 accent-field"
                    />
                    Ocultar antes do fechamento
                  </label>
                  <p className="text-xs font-semibold text-coal/60">
                    Início {formatDateTime(game.kickoffAt)} · bloqueio{" "}
                    {formatDateTime(game.lockAt)}
                  </p>
                </div>

                <div className="mt-3 grid gap-2 text-sm sm:grid-cols-5">
                  <div className="rounded-md border border-line bg-mist/70 px-3 py-2">
                    <p className="text-xs font-semibold uppercase text-coal/55">
                      Bandeira
                    </p>
                    <p className="mt-1 text-xl">{game.opponentFlag}</p>
                  </div>
                  <div className="rounded-md border border-line bg-mist/70 px-3 py-2">
                    <p className="text-xs font-semibold uppercase text-coal/55">
                      Placar atual
                    </p>
                    <p className="mt-1 font-semibold text-ink">
                      {game.scoreLabel}
                    </p>
                  </div>
                  <div className="rounded-md border border-line bg-mist/70 px-3 py-2">
                    <p className="text-xs font-semibold uppercase text-coal/55">
                      Palpites carregados
                    </p>
                    <p className="mt-1 font-semibold text-ink">
                      {game.predictionCount}
                    </p>
                  </div>
                  <div className="rounded-md border border-line bg-mist/70 px-3 py-2">
                    <p className="text-xs font-semibold uppercase text-coal/55">
                      Pagos
                    </p>
                    <p className="mt-1 font-semibold text-field">
                      {game.paidPredictionCount}
                    </p>
                  </div>
                  <div className="rounded-md border border-line bg-mist/70 px-3 py-2">
                    <p className="text-xs font-semibold uppercase text-coal/55">
                      Prêmio atual
                    </p>
                    <p className="mt-1 font-semibold text-field">
                      {game.prizeAmountFormatted}
                    </p>
                  </div>
                </div>

                <div className="mt-3 rounded-md border border-line bg-mist/60 px-3 py-2 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-ink">
                        Vencedores e financeiro deste jogo
                      </p>
                      <p className="mt-1 text-xs font-semibold text-coal/60">
                        Pendentes de pagamento: {game.pendingPaymentCount}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveSection("predictions")}
                      className="h-9 rounded-md border border-field/30 bg-white px-3 text-xs font-semibold text-field transition hover:bg-field/10"
                    >
                      Abrir palpites carregados
                    </button>
                  </div>
                  {(() => {
                    const winner = winnerForGame(game.id);

                    if (!winner || winner.status === "PENDING_SCORE") {
                      return (
                        <p className="mt-3 rounded-md bg-white px-3 py-2 text-coal/70">
                          Aguardando placar final para calcular vencedores.
                        </p>
                      );
                    }

                    if (winner.status === "NO_WINNER") {
                      return (
                        <p className="mt-3 rounded-md bg-white px-3 py-2 text-coal/70">
                          Sem vencedor neste jogo.
                        </p>
                      );
                    }

                    return (
                      <div className="mt-3 grid gap-2">
                        {winner.winners.map((item) => (
                          <div
                            key={item.playerId}
                            className="flex flex-wrap justify-between gap-2 rounded-md bg-white px-3 py-2 text-field"
                          >
                            <span className="font-semibold">{item.name}</span>
                            <span>
                              Palpite {item.predictionLabel} · Rateio{" "}
                              {winner.shareAmountFormatted}
                            </span>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>

                <div className="mt-3 rounded-md border border-field/15 bg-field/5 px-3 py-2 text-xs text-coal/75">
                  <p className="font-semibold text-ink">
                    Sync API-Football:{" "}
                    {game.apiFootballFixtureId
                      ? `Fixture ${game.apiFootballFixtureId}`
                      : "sem Fixture ID configurado"}
                  </p>
                  <p className="mt-1">
                    Última tentativa:{" "}
                    {game.scoreLastSyncedAt
                      ? formatDateTime(game.scoreLastSyncedAt)
                      : "nenhuma"}
                    {game.scoreSyncStatus ? ` · ${game.scoreSyncStatus}` : ""}
                    {game.apiFootballElapsed
                      ? ` · ${game.apiFootballElapsed}'`
                      : ""}
                  </p>
                  <p className="mt-1">
                    Status API:{" "}
                    {game.apiFootballStatusShort || game.apiFootballStatusLong
                      ? `${game.apiFootballStatusShort ?? ""} ${
                          game.apiFootballStatusLong ?? ""
                        }`.trim()
                      : "ainda não sincronizado"}
                  </p>
                  {game.scoreSyncError ? (
                    <p className="mt-1 font-semibold text-red-700">
                      Erro: {game.scoreSyncError}
                    </p>
                  ) : null}
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    disabled={isBusy}
                    className="h-10 rounded-md bg-ink px-4 text-sm font-semibold text-white transition hover:bg-ink/90 disabled:bg-coal/30"
                  >
                    Salvar alterações
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || game.status !== "ABERTO"}
                    onClick={() => closeGame(game.id)}
                    className="h-10 rounded-md border border-line bg-white px-4 text-sm font-semibold text-ink transition hover:border-sky-500/35 disabled:text-coal/35"
                  >
                    Finalizar jogo
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || !game.apiFootballFixtureId}
                    onClick={() => syncScore(game.id)}
                    className="h-10 rounded-md border border-field/30 bg-field/5 px-4 text-sm font-semibold text-field transition hover:bg-field/10 disabled:text-coal/35"
                  >
                    Buscar/Atualizar placar agora
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => deleteGame(game.id)}
                    className="h-10 rounded-md border border-red-200 bg-red-50 px-4 text-sm font-semibold text-red-700 transition hover:border-red-300 hover:bg-red-100 disabled:text-red-300"
                  >
                    Excluir jogo
                  </button>
                </div>
              </form>
              </details>
            ))}
          </div>
        </section>
        ) : null}

        {activeSection === "players" ? (
        <section id="admin-jogadores" className="rounded-3xl border border-sky-500/20 bg-white/95 p-5 shadow-panel backdrop-blur lg:col-span-2">
          <div className="flex flex-col gap-1">
            <h2 className="text-xl font-semibold text-ink">Palpiteiros</h2>
            <p className="text-sm text-coal/70">
              Cadastro do participante. Os valores ficam ligados a cada jogo
              apostado.
            </p>
          </div>

          <form
            onSubmit={handleCreatePlayer}
            className="mt-5 grid gap-3 rounded-md border border-field/15 bg-field/5 p-3 xl:grid-cols-[minmax(160px,1fr)_minmax(160px,1fr)_minmax(180px,1fr)_auto] xl:items-end"
          >
            <Field label="Novo palpiteiro">
              <TextInput name="name" placeholder="Nome completo" required />
            </Field>
            <Field label="WhatsApp" asLabel={false}>
              <WhatsappInput
                name="whatsapp"
                required
                showCountryHint={false}
              />
            </Field>
            <Field label="Comunidade temporária">
              <SelectInput name="poolId" required>
                {data.adminPools.length === 0 ? (
                  <option value="">Cadastre um bolão primeiro</option>
                ) : null}
                {data.adminPools.map((pool) => (
                  <option key={pool.id} value={pool.id}>
                    {pool.name}
                  </option>
                ))}
              </SelectInput>
            </Field>
            <button
              disabled={isBusy || data.adminPools.length === 0}
              className="h-10 rounded-md bg-field px-4 text-sm font-semibold text-white transition hover:bg-field/90 disabled:bg-coal/30"
            >
              Cadastrar palpiteiro
            </button>
          </form>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase text-coal/60">
              Classificação
            </span>
            {[
              ["PENDENCIAS", "Pendências"],
              ["NOME", "Nome"],
              ["BOLAO", "Comunidade"],
              ["MOVIMENTO", "Movimentação"]
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setPlayerSort(value as PlayerSort)}
                className={`h-9 rounded-md border px-3 text-xs font-semibold transition ${
                  playerSort === value
                    ? "border-field bg-field text-white"
                    : "border-line bg-white text-ink hover:border-field hover:text-field"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="mt-3 grid gap-2">
            {data.adminPlayers.length === 0 ? (
              <div className="rounded-md border border-line bg-mist/70 p-3 text-sm text-coal/70">
                Nenhum palpiteiro cadastrado.
              </div>
            ) : null}
            {sortedAdminPlayers.map((player) => {
              const playerFinanceEntries = financeEntriesForPlayer(player.id);
              const playerFinanceStatus =
                playerFinanceSummary.get(player.id) ?? { total: 0, pending: 0 };
              const hasPendingPayments = playerFinanceStatus.pending > 0;

              return (
              <details
                key={player.id}
                className="group rounded-lg border border-line bg-white shadow-sm"
              >
                <summary className="grid cursor-pointer gap-2 rounded-lg px-3 py-2 text-sm marker:hidden md:grid-cols-[1.1fr_1fr_1fr_auto_auto] md:items-center">
                  <div className="min-w-0">
                    <p className="truncate text-base font-bold text-ink">
                      {player.name}
                    </p>
                    <p className="text-xs font-semibold text-field group-open:hidden">
                      Abrir conta corrente
                    </p>
                  </div>
                  <span className="font-semibold text-coal/75">
                    {player.whatsappFormatted}
                  </span>
                  <span className="font-semibold text-coal/75">
                    {player.poolName ?? "Ainda sem bolão"}
                  </span>
                  <span
                    className={`rounded-md border px-2.5 py-1 text-xs font-bold ${
                      hasPendingPayments
                        ? "border-red-200 bg-red-50 text-red-700"
                        : "border-field/25 bg-field/10 text-field"
                    }`}
                  >
                    {playerFinanceStatus.total} lançamento(s)
                    {hasPendingPayments
                      ? ` · ${playerFinanceStatus.pending} pendente(s)`
                      : " · regular"}
                  </span>
                  <span className="rounded-md border border-line bg-white px-2.5 py-1 text-xs font-bold text-field">
                    Detalhes
                  </span>
                </summary>

                <div className="border-t border-line p-3">
                  <form
                    onSubmit={(event) => handleUpdatePlayer(event, player.id)}
                    className="grid gap-3 xl:grid-cols-[minmax(150px,1fr)_minmax(180px,1fr)_minmax(150px,1fr)_auto] xl:items-end"
                  >
                    <Field label="Nome">
                      <TextInput name="name" defaultValue={player.name} required />
                    </Field>
                    <Field label="WhatsApp" asLabel={false}>
                      <WhatsappInput
                        name="whatsapp"
                        defaultValue={player.whatsappFormatted}
                        required
                      />
                    </Field>
                    <Field label="Comunidade">
                      <TextInput
                        value={player.poolName ?? "Ainda sem bolão"}
                        readOnly
                      />
                    </Field>
                    <div className="flex flex-wrap gap-2 xl:justify-end">
                      <button
                        disabled={isBusy}
                        className="h-10 rounded-md bg-field px-3 text-sm font-semibold text-white transition hover:bg-field/90 disabled:bg-coal/30"
                      >
                        Salvar
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => resetPlayerPin(player.id)}
                        className="h-10 rounded-md border border-line bg-white px-3 text-sm font-semibold text-ink transition hover:border-sky-500/35 disabled:text-coal/35"
                      >
                        Resetar senha
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => deletePlayer(player.id)}
                        className="h-10 rounded-md border border-red-200 bg-red-50 px-3 text-sm font-semibold text-red-700 transition hover:bg-red-100 disabled:text-red-300"
                      >
                        Excluir
                      </button>
                    </div>
                  </form>

                  <div className="mt-3 rounded-md border border-field/15 bg-field/5 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-ink">
                        Conta corrente
                      </p>
                      <span className="rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-coal/65">
                        {player.whatsappFormatted}
                      </span>
                    </div>
                    <div className="mt-3 grid gap-2 text-sm md:grid-cols-2">
                      {playerFinanceEntries.length === 0 ? (
                      <p className="rounded-md bg-white px-3 py-2 text-coal/70">
                        Nenhum palpite financeiro registrado.
                      </p>
                    ) : null}
                    {playerFinanceEntries.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex flex-wrap justify-between gap-2 rounded-md bg-white px-3 py-2"
                      >
                        <span className="font-semibold text-ink">
                          {entry.gameLabel} · {entry.predictionLabel}
                        </span>
                        <span className={entry.isPaid ? "text-field" : "text-red-700"}>
                          {entry.amountFormatted} ·{" "}
                          {entry.isPaid ? "Pago" : "Aguardando pagamento"}
                        </span>
                      </div>
                    ))}
                    </div>
                  </div>
                </div>
              </details>
              );
            })}
          </div>
        </section>
        ) : null}

        {activeSection === "finance" ? (
        <section id="admin-financeiro" className="rounded-3xl border border-sky-500/20 bg-white/95 p-5 shadow-panel backdrop-blur lg:col-span-2">
          <div className="flex flex-col gap-1">
            <h2 className="text-xl font-semibold text-ink">Financeiro por aposta</h2>
            <p className="text-sm text-coal/70">
              Valor individual separado por apostador, WhatsApp e jogo apostado.
            </p>
          </div>

          <div className="mt-5 grid gap-3 rounded-md border border-line bg-mist/60 p-3 md:grid-cols-[1fr_0.9fr_0.65fr_auto] md:items-end">
            <Field label="Buscar">
              <TextInput
                value={financeSearch}
                onChange={(event) => setFinanceSearch(event.target.value)}
                placeholder="Nome, WhatsApp, jogo ou palpite"
              />
            </Field>
            <Field label="Jogo">
              <SelectInput
                value={financeGameId}
                onChange={(event) => setFinanceGameId(event.target.value)}
              >
                <option value="">Todos os jogos</option>
                {data.adminGames.map((game) => (
                  <option key={game.id} value={game.id}>
                    Brasil x {game.opponent}
                  </option>
                ))}
              </SelectInput>
            </Field>
            <Field label="Pagamento">
              <SelectInput
                value={financePaymentFilter}
                onChange={(event) =>
                  setFinancePaymentFilter(event.target.value as PaymentFilter)
                }
              >
                <option value="TODOS">Todos</option>
                <option value="PAGO">Pagos</option>
                <option value="PENDENTE">Pendentes</option>
              </SelectInput>
            </Field>
            <button
              type="button"
              onClick={() => {
                setFinanceSearch("");
                setFinanceGameId("");
                setFinancePaymentFilter("TODOS");
              }}
              className="h-10 rounded-md border border-line bg-white px-3 text-sm font-semibold text-ink transition hover:border-field hover:text-field"
            >
              Limpar
            </button>
          </div>

          <p className="mt-3 text-xs font-semibold text-coal/60">
            Exibindo {filteredFinanceEntries.length} de{" "}
            {data.adminFinanceEntries.length} lançamento(s).
          </p>

          <div className="mt-3 overflow-x-auto">
            <table className="min-w-full border-separate border-spacing-0 text-left text-sm">
              <thead>
                <tr className="bg-mist text-xs uppercase text-coal/65">
                  <th className="rounded-l-md border-y border-l border-line px-3 py-2 font-semibold">
                    Apostador
                  </th>
                  <th className="border-y border-line px-3 py-2 font-semibold">
                    WhatsApp
                  </th>
                  <th className="border-y border-line px-3 py-2 font-semibold">
                    Jogo
                  </th>
                  <th className="border-y border-line px-3 py-2 font-semibold">
                    Palpite
                  </th>
                  <th className="border-y border-line px-3 py-2 font-semibold">
                    Valor
                  </th>
                  <th className="rounded-r-md border-y border-r border-line px-3 py-2 font-semibold">
                    Baixa
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredFinanceEntries.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-8 text-center text-coal/60">
                      Nenhuma aposta financeira encontrada para os filtros.
                    </td>
                  </tr>
                ) : null}
                {filteredFinanceEntries.map((entry) => (
                  <tr key={entry.id}>
                    <td className="border-b border-line px-3 py-2 font-semibold text-ink">
                      {entry.playerName}
                    </td>
                    <td className="border-b border-line px-3 py-2 text-coal/75">
                      {entry.playerWhatsapp}
                    </td>
                    <td className="border-b border-line px-3 py-2 text-coal/75">
                      {entry.gameLabel}
                    </td>
                    <td className="border-b border-line px-3 py-2 text-coal/75">
                      <span className="inline-flex rounded-md bg-mist px-2.5 py-1 text-xs font-semibold text-coal/50 blur-[1.5px]">
                        Palpite oculto
                      </span>
                    </td>
                    <td className="border-b border-line px-3 py-2 font-semibold text-field">
                      {entry.amountFormatted}
                    </td>
                    <td className="border-b border-line px-3 py-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                            entry.isPaid
                              ? "bg-field/10 text-field"
                              : "bg-red-50 text-red-700"
                          }`}
                        >
                          {entry.isPaid
                            ? `Pago${entry.paidAt ? ` em ${formatDateTime(entry.paidAt)}` : ""}`
                            : "Aguardando confirmação de pagamento"}
                        </span>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setPredictionPaid(entry.id, !entry.isPaid)}
                          className="h-8 rounded-md border border-line bg-white px-3 text-xs font-semibold text-ink transition hover:border-field hover:text-field disabled:text-coal/35"
                        >
                          {entry.isPaid ? "Marcar pendente" : "Dar baixa"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs font-semibold text-coal/60">
            Os palpites ficam ocultos nesta aba. Use Auditoria para abrir detalhes por palpiteiro.
          </p>
        </section>
        ) : null}

        {activeSection === "predictions" ? (
        <section id="admin-palpites" className="rounded-3xl border border-sky-500/20 bg-white/95 p-5 shadow-panel backdrop-blur lg:col-span-2">
          <div className="flex flex-col gap-1">
            <h2 className="text-xl font-semibold text-ink">Todos os palpites</h2>
            <p className="text-sm text-coal/70">
              Visão operacional com palpites embaçados. Abra os detalhes completos pela aba Auditoria.
            </p>
          </div>

          <div className="mt-5 grid gap-3 rounded-md border border-line bg-mist/60 p-3 md:grid-cols-[1fr_0.9fr_0.65fr_auto] md:items-end">
            <Field label="Buscar">
              <TextInput
                value={predictionSearch}
                onChange={(event) => setPredictionSearch(event.target.value)}
                placeholder="Nome, WhatsApp, jogo ou palpite"
              />
            </Field>
            <Field label="Jogo">
              <SelectInput
                value={predictionGameId}
                onChange={(event) => setPredictionGameId(event.target.value)}
              >
                <option value="">Todos os jogos</option>
                {data.adminGames.map((game) => (
                  <option key={game.id} value={game.id}>
                    Brasil x {game.opponent}
                  </option>
                ))}
              </SelectInput>
            </Field>
            <Field label="Pagamento">
              <SelectInput
                value={predictionPaymentFilter}
                onChange={(event) =>
                  setPredictionPaymentFilter(event.target.value as PaymentFilter)
                }
              >
                <option value="TODOS">Todos</option>
                <option value="PAGO">Pagos</option>
                <option value="PENDENTE">Pendentes</option>
              </SelectInput>
            </Field>
            <button
              type="button"
              onClick={() => {
                setPredictionSearch("");
                setPredictionGameId("");
                setPredictionPaymentFilter("TODOS");
              }}
              className="h-10 rounded-md border border-line bg-white px-3 text-sm font-semibold text-ink transition hover:border-field hover:text-field"
            >
              Limpar
            </button>
          </div>

          <p className="mt-3 text-xs font-semibold text-coal/60">
            Exibindo {filteredAdminPredictions.length} de{" "}
            {data.adminPredictions.length} palpite(s).
          </p>

          <div className="mt-3 overflow-x-auto">
            <table className="min-w-full border-separate border-spacing-0 text-left text-sm">
              <thead>
                <tr className="bg-mist text-xs uppercase text-coal/65">
                  <th className="rounded-l-md border-y border-l border-line px-3 py-2 font-semibold">
                    Jogador
                  </th>
                  <th className="border-y border-line px-3 py-2 font-semibold">
                    WhatsApp
                  </th>
                  <th className="border-y border-line px-3 py-2 font-semibold">
                    Jogo
                  </th>
                  <th className="border-y border-line px-3 py-2 font-semibold">
                    Palpite
                  </th>
                  <th className="border-y border-line px-3 py-2 font-semibold">
                    Pagamento
                  </th>
                  <th className="border-y border-line px-3 py-2 font-semibold">
                    Atualizado
                  </th>
                  <th className="rounded-r-md border-y border-r border-line px-3 py-2 font-semibold">
                    Ações
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredAdminPredictions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-8 text-center text-coal/60">
                      Nenhum palpite encontrado para os filtros.
                    </td>
                  </tr>
                ) : null}
                {filteredAdminPredictions.map((prediction) => (
                  <tr key={prediction.id}>
                    <td className="border-b border-line px-3 py-2 font-semibold text-ink">
                      {prediction.playerName}
                    </td>
                    <td className="border-b border-line px-3 py-2 text-coal/75">
                      {prediction.playerWhatsapp}
                    </td>
                    <td className="border-b border-line px-3 py-2 text-coal/75">
                      {prediction.gameLabel}
                    </td>
                    <td className="border-b border-line px-3 py-2">
                      <span className="rounded-md bg-field/10 px-2.5 py-1 text-xs font-semibold text-field">
                        <span className="inline-flex rounded-md bg-mist px-2.5 py-1 text-xs font-semibold text-coal/50 blur-[1.5px]">
                        Palpite oculto
                      </span>
                      </span>
                    </td>
                    <td className="border-b border-line px-3 py-2">
                      <span
                        className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                          prediction.isPaid
                            ? "bg-field/10 text-field"
                            : "bg-red-50 text-red-700"
                        }`}
                      >
                        {prediction.isPaid ? "Pago" : "Aguardando pagamento"}
                      </span>
                    </td>
                    <td className="border-b border-line px-3 py-2 text-coal/65">
                      {formatDateTime(prediction.updatedAt)}
                    </td>
                    <td className="border-b border-line px-3 py-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => deleteAdminPrediction(prediction.id)}
                        className="h-8 rounded-md border border-red-200 bg-red-50 px-3 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:text-red-300"
                      >
                        Excluir
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs font-semibold text-coal/60">
            O asterisco (*) identifica palpite aguardando confirmação de
            pagamento.
          </p>
        </section>
        ) : null}

        {activeSection === "audit" ? (
        <section id="admin-auditoria" className="rounded-3xl border border-sky-500/20 bg-white/95 p-5 shadow-panel backdrop-blur lg:col-span-2">
          <div className="flex flex-col gap-1">
            <h2 className="text-xl font-semibold text-ink">Trilha de auditoria dos palpites</h2>
            <p className="text-sm text-coal/70">
              Registro de criação, edição e exclusão de palpites.
            </p>
          </div>

          <div className="mt-5 overflow-x-auto">
            <table className="min-w-full border-separate border-spacing-0 text-left text-sm">
              <thead>
                <tr className="bg-mist text-xs uppercase text-coal/65">
                  <th className="rounded-l-md border-y border-l border-line px-3 py-2 font-semibold">
                    Horário
                  </th>
                  <th className="border-y border-line px-3 py-2 font-semibold">
                    Ação
                  </th>
                  <th className="border-y border-line px-3 py-2 font-semibold">
                    Jogador
                  </th>
                  <th className="border-y border-line px-3 py-2 font-semibold">
                    WhatsApp
                  </th>
                  <th className="border-y border-line px-3 py-2 font-semibold">
                    Jogo
                  </th>
                  <th className="border-y border-line px-3 py-2 font-semibold">
                    Antes
                  </th>
                  <th className="rounded-r-md border-y border-r border-line px-3 py-2 font-semibold">
                    Depois
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.predictionAudits.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-8 text-center text-coal/60">
                      Nenhum evento de auditoria registrado ainda.
                    </td>
                  </tr>
                ) : null}
                {data.predictionAudits.map((audit) => (
                  <tr key={audit.id}>
                    <td className="border-b border-line px-3 py-2 text-coal/65">
                      {formatDateTime(audit.createdAt)}
                    </td>
                    <td className="border-b border-line px-3 py-2">
                      <span className="rounded-md bg-ink px-2.5 py-1 text-xs font-semibold text-white">
                        {auditActionLabel(audit.action)}
                      </span>
                    </td>
                    <td className="border-b border-line px-3 py-2 font-semibold text-ink">
                      {audit.playerName}
                    </td>
                    <td className="border-b border-line px-3 py-2 text-coal/75">
                      {audit.playerWhatsapp}
                    </td>
                    <td className="border-b border-line px-3 py-2 text-coal/75">
                      {audit.gameLabel}
                    </td>
                    <td className="border-b border-line px-3 py-2 text-coal/75">
                      {audit.previousLabel ?? "-"}
                    </td>
                    <td className="border-b border-line px-3 py-2 text-coal/75">
                      {audit.nextLabel ?? "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        ) : null}
      </div>

      {activeModal ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/45 px-4 py-5 backdrop-blur-sm sm:items-center"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-line bg-white p-4 shadow-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold text-ink">
                  {activeModal === "pool" ? "Cadastrar comunidade" : "Cadastrar disputa"}
                </h2>
                <p className="mt-1 text-sm text-coal/70">
                  {activeModal === "pool"
                    ? "Defina a bet, logo, financeiro padrão e PIX padrão."
                    : "Cadastre o jogo dentro de um bolão e informe o valor por palpite."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  resetNewGameFormState();
                  setActiveModal(null);
                }}
                className="flex h-11 w-11 items-center justify-center rounded-md border border-line text-lg font-semibold text-coal transition hover:border-field hover:text-field"
                aria-label="Fechar cadastro"
              >
                ×
              </button>
            </div>

            {activeModal === "pool" ? (
              <form onSubmit={handleCreatePool} className="mt-5 grid gap-3">
                <Field label="Nome da bet">
                  <TextInput
                    name="name"
                    placeholder="bet Barão by d. Rosa"
                    required
                  />
                </Field>
                <Field label="PIX padrão">
                  <TextInput
                    name="pixKey"
                    placeholder="91 98258-5313"
                    defaultValue="91 98258-5313"
                    required
                  />
                </Field>
                <Field label="Financeiro padrão">
                  <TextInput
                    name="pixOwner"
                    placeholder="Rosely Silva"
                    defaultValue="Rosely Silva"
                    required
                  />
                </Field>
                <button
                  disabled={isBusy}
                  className="h-11 rounded-md bg-field px-4 text-sm font-semibold text-white transition hover:bg-field/90 disabled:bg-coal/30"
                >
                  Salvar comunidade
                </button>
              </form>
            ) : null}

            {activeModal === "game" ? (
              <form onSubmit={handleCreateGame} className="mt-5 grid gap-3 md:grid-cols-2">
                <Field label="Evento">
                  <SelectInput
                    name="eventId"
                    required
                    value={newGameEventId}
                    onChange={(event) => setNewGameEventId(event.target.value)}
                  >
                    {adminEvents.length === 0 ? (
                      <option value="">Cadastre um evento primeiro</option>
                    ) : null}
                    {adminEvents.map((event) => (
                      <option key={event.id} value={event.id}>
                        {event.name} · {event.category || "Sem categoria"} · {event.type || "Tipo não definido"}
                      </option>
                    ))}
                  </SelectInput>
                </Field>

                <input
                  type="hidden"
                  name="poolId"
                  value={
                    adminEvents.find((event) => event.id === newGameEventId)
                      ?.eventCommunities?.[0]?.pool?.id ?? ""
                  }
                />
                <OpponentField
                  value={newGameOpponent}
                  onValueChange={setNewGameOpponent}
                />
                <Field label="Fase">
                  <TextInput
                    name="phase"
                    value={newGamePhase}
                    onChange={(event) => setNewGamePhase(event.target.value)}
                    placeholder="Fase de grupos"
                    required
                  />
                </Field>
                <Field label="Data/hora">
                  <TextInput
                    name="kickoffAt"
                    type="datetime-local"
                    value={newGameKickoffAt}
                    onChange={(event) => setNewGameKickoffAt(event.target.value)}
                    required
                  />
                </Field>
                <input type="hidden" name="valorBolao" value="0" />

                <div className="rounded-md border border-sky-500/35/40 bg-sky-50 p-3 text-sm font-semibold text-ink md:col-span-2">
                  Valor, PIX, financeiro e regra específica pertencem à Publicação da Disputa por comunidade.
                  A Disputa herda o Evento e depois pode ser publicada em uma ou mais comunidades.
                </div>

                <div className="rounded-lg border border-line bg-white/80 p-3 md:col-span-2">
                  <h3 className="text-sm font-bold text-ink">
                    Publicações por comunidade
                  </h3>
                  <p className="mt-1 text-xs font-semibold text-coal/60">
                    Marque onde esta Disputa será publicada. Cada comunidade pode ter valor, PIX, financeiro e regra própria.
                  </p>

                  <div className="mt-3 grid gap-3">
                    {(adminEvents.find((event) => event.id === newGameEventId)?.eventCommunities ?? []).map((eventCommunity) => {
                      const pool = eventCommunity.pool;
                      const fullPool = pool
                        ? data.adminPools.find((adminPool) => adminPool.id === pool.id)
                        : null;

                      if (!pool) return null;

                      return (
                        <div key={pool.id} className="rounded-md border border-line bg-mist/40 p-3">
                          <label className="flex items-center gap-2 text-sm font-bold text-ink">
                            <input
                              name={`contestCommunity:${pool.id}`}
                              type="checkbox"
                              className="h-4 w-4 accent-field"
                              defaultChecked
                            />
                            Publicar em {pool.name}
                          </label>

                          <div className="mt-3 grid gap-3 md:grid-cols-2">
                            <Field label="Valor desta comunidade">
                              <TextInput
                                name={`contestEntryFee:${pool.id}`}
                                placeholder="Ex.: 20,00"
                                inputMode="decimal"
                              />
                            </Field>

                            <Field label="PIX desta comunidade">
                              <TextInput
                                name={`contestPixKey:${pool.id}`}
                                defaultValue={fullPool?.pixKey ?? ""}
                                placeholder="Chave PIX"
                              />
                            </Field>

                            <Field label="Financeiro desta comunidade">
                              <TextInput
                                name={`contestFinancialOwner:${pool.id}`}
                                defaultValue={fullPool?.pixOwner ?? ""}
                                placeholder="Responsável financeiro"
                              />
                            </Field>

                            <Field label="Regra específica opcional" asLabel={false}>
                              <textarea
                                name={`contestPrizeRule:${pool.id}`}
                                className="min-h-[72px] rounded-md border border-line px-3 py-2 text-sm font-normal text-ink outline-none transition focus:border-field focus:ring-2 focus:ring-field/15"
                                placeholder="Se vazio, herda a regra do Evento."
                              />
                            </Field>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div className="rounded-lg border border-field/15 bg-field/5 p-3 md:col-span-2">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-ink">
                        Integração/API da disputa
                      </p>
                      <p className="mt-1 text-xs font-semibold text-coal/60">
                        A disputa pode herdar a API do Evento, mas atualização manual continua permitida. O Fixture/API ID
                        é o número que fica gravado no jogo para atualizar o
                        placar automaticamente.
                      </p>
                    </div>
                    <span
                      className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                        data.apiFootballKeyConfigured
                          ? "border-field/20 bg-white text-field"
                          : "border-sky-500/35/40 bg-sky-50 text-ink"
                      }`}
                    >
                      {data.apiFootballKeyConfigured
                        ? "API Key salva"
                        : "API Key pendente"}
                    </span>
                  </div>

                  <div className="mt-3 grid gap-3 md:grid-cols-2">
                    <Field label="Fixture/API ID">
                      <TextInput
                        name="apiFootballFixtureId"
                        value={newGameFixtureId}
                        onChange={(event) =>
                          setNewGameFixtureId(event.target.value)
                        }
                        inputMode="numeric"
                        placeholder="Ex.: 1234567"
                      />
                    </Field>
                    <Field label="Link de referência/API do jogo">
                      <TextInput
                        name="scoreSourceUrl"
                        inputMode="url"
                        placeholder="https://v3.football.api-sports.io/fixtures?id=..."
                      />
                    </Field>
                    <Field label="League ID / campeonato">
                      <TextInput
                        name="apiFootballLeagueId"
                        inputMode="numeric"
                        placeholder="Use a busca da aba API-Football"
                      />
                    </Field>
                    <Field label="Temporada">
                      <TextInput
                        name="apiFootballSeason"
                        inputMode="numeric"
                        placeholder="2026"
                      />
                    </Field>
                    <Field label="Team ID Brasil">
                      <TextInput
                        name="apiFootballBrazilTeamId"
                        inputMode="numeric"
                        placeholder="ID numérico da seleção"
                      />
                    </Field>
                    <Field label="Team ID adversário">
                      <TextInput
                        name="apiFootballOpponentTeamId"
                        inputMode="numeric"
                        placeholder="ID numérico do adversário"
                      />
                    </Field>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={(event) =>
                        searchFixturesForGameModal(event.currentTarget.form)
                      }
                      className="h-9 rounded-md bg-field px-3 text-xs font-semibold text-white transition hover:bg-field/90 disabled:bg-coal/30"
                    >
                      Buscar fixture e preencher
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        resetNewGameFormState();
                        setActiveModal(null);
                        setActiveSection("api");
                      }}
                      className="h-9 rounded-md border border-field/20 bg-white px-3 text-xs font-semibold text-field transition hover:bg-field/10"
                    >
                      Abrir buscador API-Football
                    </button>
                  </div>
                  {gameModalFixtureStatus ? (
                    <p className="mt-3 rounded-md border border-sky-500/35/30 bg-sky-50 px-3 py-2 text-xs font-semibold text-ink">
                      {gameModalFixtureStatus}
                    </p>
                  ) : null}
                  {gameModalFixtureCandidates.length > 0 ? (
                    <div className="mt-3 grid gap-2">
                      {gameModalFixtureCandidates.map((fixture) => (
                        <button
                          key={fixture.fixtureId}
                          type="button"
                          onClick={() => applyFixtureToGameModal(fixture)}
                          className="rounded-md border border-line bg-white px-3 py-2 text-left text-xs font-semibold text-ink transition hover:border-field hover:bg-field/5"
                        >
                          <span className="block text-sm">
                            Brasil x {fixture.opponent}
                          </span>
                          <span className="mt-1 block text-coal/65">
                            Fixture {fixture.fixtureId} · {fixture.round} ·{" "}
                            {formatDateTime(fixture.kickoffAt)}
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
                <Field label="Regra para os palpiteiros">
                  <TextInput
                    name="predictionRule"
                    defaultValue={DEFAULT_PREDICTION_RULE}
                    required
                  />
                </Field>
                <Field label="Status">
                  <SelectInput name="status" defaultValue="ABERTO">
                    <option value="ABERTO">Aberto</option>
                    <option value="ENCERRADO">Finalizado</option>
                  </SelectInput>
                </Field>
                <div className="md:col-span-2">
                  <ScoreFields />
                </div>
                <label className="flex items-center gap-2 text-sm font-semibold text-coal md:col-span-2">
                  <input
                    name="hidePredictionsUntilLocked"
                    type="checkbox"
                    defaultChecked
                    className="h-4 w-4 accent-field"
                  />
                  Ocultar palpites dos outros até 10 minutos antes do jogo
                </label>
                <button
                  disabled={isBusy || data.adminPools.length === 0}
                  className="h-11 rounded-md bg-field px-4 text-sm font-semibold text-white transition hover:bg-field/90 disabled:bg-coal/30 md:col-span-2"
                >
                  Salvar jogo
                </button>
              </form>
            ) : null}
          </div>
        </div>
      ) : null}
      <footer className="mt-24 border-t border-blue-700 bg-white/80 px-4 py-4 text-right text-xs font-semibold text-coal/60">
        Made by F.L.O.W since 2025
      </footer>
    </main>

  );
}
