import { useCallback, useEffect, useRef, useState } from "react";
import { createGameWsClient, type GameWsClient, type ServerEventHandler } from "../lib/gameWsClient";
import { toWebSocketUrl } from "../lib/wsUrl";
import {
  SERVER_URL,
  STARTING_CHIPS,
  type ActionBroadcast,
  type HandStartedPayload,
  type PlayerAction,
  type PlayerActionType,
  type RequestActionPayload,
  type SeatView,
  type ShowdownResultPayload,
  type TableEntry,
} from "../types/game";
import { toHoleCardTuple } from "../components/CardFace";

function formatActionLabel(data: ActionBroadcast): string {
  if (data.action === "CALL" && (data.amount ?? 0) === 0) return "CHECK";
  if (data.amount) return `${data.action} ${data.amount}`;
  return data.action;
}

function applyStreetBetsToSeats(
  prev: Record<number, SeatView>,
  streetBets: Record<number, number> | undefined,
  resetAll = false,
): Record<number, SeatView> {
  const copy = { ...prev };
  for (const key of Object.keys(copy)) {
    const seatNum = Number(key);
    copy[seatNum] = {
      ...copy[seatNum]!,
      streetBet: resetAll
        ? 0
        : streetBets
          ? (streetBets[seatNum] ?? 0)
          : copy[seatNum]!.streetBet,
    };
  }
  return copy;
}

function resetSeatsForNewHand(prev: Record<number, SeatView>): Record<number, SeatView> {
  const copy = { ...prev };
  for (const key of Object.keys(copy)) {
    copy[Number(key)] = {
      ...copy[Number(key)]!,
      folded: false,
      lastAction: "",
      streetBet: 0,
      isWinner: false,
      inHand: true,
      sittingOut: false,
    };
  }
  return copy;
}

function applyHandParticipation(
  prev: Record<number, SeatView>,
  seatsInHand: number[] | undefined,
): Record<number, SeatView> {
  if (!seatsInHand) return prev;
  const active = new Set(seatsInHand);
  const copy = { ...prev };
  for (const key of Object.keys(copy)) {
    const seatNum = Number(key);
    const seat = copy[seatNum]!;
    const inHand = active.has(seatNum);
    const sittingOut = !inHand && seat.chips > 0;
    copy[seatNum] = {
      ...seat,
      inHand,
      sittingOut,
      lastAction: sittingOut ? "SIT OUT" : "",
    };
  }
  return copy;
}

export function useGameSocket() {
  const clientRef = useRef<GameWsClient | null>(null);
  const [connected, setConnected] = useState(false);
  const [queueInfo, setQueueInfo] = useState("대기열에 참가하세요");
  const [gameId, setGameId] = useState<string | null>(null);
  const [mySeat, setMySeat] = useState<number | null>(null);
  const [seats, setSeats] = useState<Record<number, SeatView>>({});
  const [pot, setPot] = useState(0);
  const [street, setStreet] = useState("WAITING");
  const [handNumber, setHandNumber] = useState(0);
  const [pendingAction, setPendingAction] = useState<RequestActionPayload | null>(
    null,
  );
  const [myHoleCards, setMyHoleCards] = useState<[string, string] | null>(null);
  const [board, setBoard] = useState<string[]>([]);
  const [raiseAmount, setRaiseAmount] = useState(0);
  const [currentTurnSeat, setCurrentTurnSeat] = useState<number | null>(null);
  const [statusLog, setStatusLog] = useState("");
  const [showdownResult, setShowdownResult] =
    useState<ShowdownResultPayload | null>(null);
  const [revealedHoleCards, setRevealedHoleCards] = useState<
    Record<number, [string, string]>
  >({});
  const [buttonSeat, setButtonSeat] = useState<number | null>(null);
  const [sbSeat, setSbSeat] = useState<number | null>(null);
  const [bbSeat, setBbSeat] = useState<number | null>(null);
  const [blinds, setBlinds] = useState<{ sb: number; bb: number } | null>(
    null,
  );

  const applyBlindPositions = useCallback((data: {
    buttonSeat?: number;
    sbSeat?: number;
    bbSeat?: number;
    blinds?: { sb: number; bb: number };
  }) => {
    if (data.buttonSeat !== undefined) setButtonSeat(data.buttonSeat);
    if (data.sbSeat !== undefined) setSbSeat(data.sbSeat);
    if (data.bbSeat !== undefined) setBbSeat(data.bbSeat);
    if (data.blinds !== undefined) setBlinds(data.blinds);
  }, []);

  useEffect(() => {
    const wsUrl = toWebSocketUrl(SERVER_URL);
    const client = createGameWsClient(wsUrl);
    clientRef.current = client;

    const applyCardState = (holeCards?: string[], nextBoard?: string[]) => {
      if (holeCards && holeCards.length >= 2) {
        const tuple = toHoleCardTuple(holeCards);
        if (tuple) setMyHoleCards(tuple);
      }
      if (nextBoard !== undefined) setBoard(nextBoard);
    };

    const onConnect = () => {
      setConnected(true);
      setQueueInfo("서버 연결됨 — 대기열 입장 가능");
    };

    const onDisconnect = () => {
      setConnected(false);
      setQueueInfo("서버 연결 끊김");
    };

    const onQueueJoined: ServerEventHandler = (payload) => {
      const data = payload as {
        position: number;
        queueSize: number;
        waitMs: number;
      };
      setQueueInfo(
        `대기열 ${data.position}번째 (${data.queueSize}/6) · ${Math.round(data.waitMs / 1000)}초 후 봇 매칭`,
      );
    };

    const onQueueError: ServerEventHandler = (payload) => {
      const data = payload as { message: string };
      setQueueInfo(`오류: ${data.message}`);
    };

    const onGameStarted: ServerEventHandler = (payload) => {
      const data = payload as {
        gameId: string;
        seat: number;
        table: TableEntry[];
        holeCards?: string[];
        board?: string[];
      };
      setGameId(data.gameId);
      setMySeat(data.seat);
      setPot(0);
      setStreet("PREFLOP");
      setHandNumber(0);
      setPendingAction(null);
      setMyHoleCards(null);
      setBoard(data.board ?? []);
      setCurrentTurnSeat(null);
      setButtonSeat(null);
      setSbSeat(null);
      setBbSeat(null);
      setBlinds(null);
      applyCardState(data.holeCards, data.board ?? []);
      setQueueInfo(`게임 시작! 내 시트: ${data.seat}`);

      const next: Record<number, SeatView> = {};
      for (const p of data.table) {
        next[p.seat] = {
          seat: p.seat,
          id: p.id,
          isBot: p.isBot,
          chips: STARTING_CHIPS,
          lastAction: "",
          folded: false,
          streetBet: 0,
        };
      }
      setSeats(next);
    };

    const onHandStarted: ServerEventHandler = (payload) => {
      const data = payload as HandStartedPayload;
      setHandNumber(data.handNumber);
      setStreet(data.street);
      setCurrentTurnSeat(null);
      setShowdownResult(null);
      setRevealedHoleCards({});
      applyBlindPositions(data);
      applyCardState(data.holeCards, data.board);
      setSeats((prev) =>
        applyHandParticipation(resetSeatsForNewHand(prev), data.seatsInHand),
      );
    };

    const onPlayerActionBroadcast: ServerEventHandler = (payload) => {
      const data = payload as ActionBroadcast;
      setPot(data.pot);
      setStreet(data.street);
      setHandNumber(data.handNumber);
      applyCardState(data.holeCards, data.board);
      applyBlindPositions(data);

      if (data.showdownResult) {
        const result = data.showdownResult;
        setShowdownResult(result);
        setCurrentTurnSeat(null);
        setPendingAction(null);
        setPot(0);

        const revealed: Record<number, [string, string]> = {};
        for (const [seatKey, cards] of Object.entries(
          result.revealedHoleCards,
        )) {
          const tuple = toHoleCardTuple(cards);
          if (tuple) revealed[Number(seatKey)] = tuple;
        }
        setRevealedHoleCards(revealed);

        const winnerSeats = new Set(result.winners.map((w) => w.seat));
        setSeats((prev) => {
          const copy = { ...prev };
          for (const w of result.winners) {
            const current = copy[w.seat];
            if (current) {
              copy[w.seat] = {
                ...current,
                chips: w.chips,
                isWinner: true,
                lastAction: `${w.handLabel} (+${w.amountWon.toLocaleString()})`,
                streetBet: 0,
              };
            }
          }
          for (const key of Object.keys(copy)) {
            const seatNum = Number(key);
            if (!winnerSeats.has(seatNum) && copy[seatNum]) {
              copy[seatNum] = { ...copy[seatNum]!, streetBet: 0 };
            }
          }
          return copy;
        });

        const summary = result.winners
          .map(
            (w) =>
              `시트 ${w.seat} ${w.handLabel} (+${w.amountWon.toLocaleString()})`,
          )
          .join(" · ");
        setStatusLog(
          result.endedByFold
            ? `🏆 폴드 승리 — ${summary}`
            : `🏆 SHOWDOWN — ${summary}`,
        );
        return;
      }

      if (data.pendingTurn) {
        setCurrentTurnSeat(data.currentTurnSeat);
        setSeats((prev) => applyStreetBetsToSeats(prev, data.streetBets));
        return;
      }

      setCurrentTurnSeat(null);

      if (data.roundClosed) {
        setSeats((prev) => applyStreetBetsToSeats(prev, data.streetBets, true));
        setStatusLog(
          `[${data.street}] 라운드 종료 · 팟 ${data.pot.toLocaleString()} · 보드 ${data.board.length}장`,
        );
        return;
      }

      setSeats((prev) => {
        const withBets = applyStreetBetsToSeats(prev, data.streetBets);
        const current = withBets[data.seat];
        if (!current) return withBets;
        return {
          ...withBets,
          [data.seat]: {
            ...current,
            chips: data.chips,
            lastAction: formatActionLabel(data),
            folded: data.action === "FOLD" ? true : current.folded,
            streetBet: data.streetBets?.[data.seat] ?? current.streetBet,
          },
        };
      });

      setStatusLog(
        `[${data.street}] 시트 ${data.seat} ${formatActionLabel(data)} · 팟 ${data.pot}`,
      );
    };

    const onRequestAction: ServerEventHandler = (payload) => {
      const data = payload as RequestActionPayload;
      setPendingAction(data);
      setCurrentTurnSeat(data.currentTurnSeat);
      applyCardState(data.holeCards, data.board);
      setStatusLog(
        `내 턴! ${data.street} · 콜 ${data.toCall} · ${data.timeoutMs / 1000}초`,
      );
    };

    const onActionError: ServerEventHandler = (payload) => {
      const data = payload as { message: string };
      setStatusLog(`액션 오류: ${data.message}`);
    };

    client.on("connect", onConnect);
    client.on("disconnect", onDisconnect);
    client.on("queue_joined", onQueueJoined);
    client.on("queue_error", onQueueError);
    client.on("game_started", onGameStarted);
    client.on("hand_started", onHandStarted);
    client.on("player_action_broadcast", onPlayerActionBroadcast);
    client.on("request_action", onRequestAction);
    client.on("action_error", onActionError);

    client.connect();

    return () => {
      client.off("connect", onConnect);
      client.off("disconnect", onDisconnect);
      client.off("queue_joined", onQueueJoined);
      client.off("queue_error", onQueueError);
      client.off("game_started", onGameStarted);
      client.off("hand_started", onHandStarted);
      client.off("player_action_broadcast", onPlayerActionBroadcast);
      client.off("request_action", onRequestAction);
      client.off("action_error", onActionError);
      client.disconnect();
      clientRef.current = null;
    };
  }, [applyBlindPositions]);

  useEffect(() => {
    if (pendingAction) setRaiseAmount(pendingAction.minRaise);
  }, [pendingAction]);

  const joinQueue = useCallback(() => {
    clientRef.current?.emitJoinQueue();
    setQueueInfo("대기열 입장 요청 중…");
  }, []);

  const sendAction = useCallback(
    (action: PlayerActionType) => {
      const client = clientRef.current;
      if (!pendingAction || !client) return;

      if (action === "RAISE") {
        if (!pendingAction.canRaise) {
          setStatusLog("레이즈 가능 금액이 부족합니다.");
          return;
        }
        if (
          raiseAmount < pendingAction.minRaise ||
          raiseAmount > pendingAction.maxRaiseTo
        ) {
          setStatusLog(
            `레이즈는 ${pendingAction.minRaise} ~ ${pendingAction.maxRaiseTo} 범위여야 합니다.`,
          );
          return;
        }
      }

      const payload: PlayerAction =
        action === "RAISE"
          ? { action: "RAISE", amount: raiseAmount }
          : { action };

      client.emitPlayerAction(payload);
      setPendingAction(null);
      setCurrentTurnSeat(null);
    },
    [pendingAction, raiseAmount],
  );

  const isMyTurn = pendingAction !== null && pendingAction.seat === mySeat;

  return {
    connected,
    queueInfo,
    gameId,
    mySeat,
    seats,
    pot,
    street,
    handNumber,
    pendingAction,
    myHoleCards,
    board,
    raiseAmount,
    setRaiseAmount,
    currentTurnSeat,
    statusLog,
    isMyTurn,
    showdownResult,
    revealedHoleCards,
    buttonSeat,
    sbSeat,
    bbSeat,
    blinds,
    joinQueue,
    sendAction,
  };
}
