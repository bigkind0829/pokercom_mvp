import { Dealer, type Card } from "./dealer.js";
import { PotManager } from "./potManager.js";
import {
  ACTION_TIMEOUT_MS,
  BETTING_ROUND_GUARD,
  BLIND_TABLE,
  BOT_ACTION_DELAY_MS,
  HANDS_PER_BLIND_LEVEL,
  NEXT_STREET,
  POSTFLOP_STREETS,
  SHOWDOWN_DISPLAY_MS,
  STARTING_CHIPS,
  TABLE_SIZE,
} from "./engineConstants.js";
import {
  assignBlinds,
  anchorSeatForPostflopFirstAct,
  anchorSeatForPreflopFirstAct,
  nextSeatClockwise,
  orderSeatsClockwise,
  resolveButtonForBlinds,
} from "./engineSeating.js";
import type {
  GameStatus,
  LobbyPlayer,
  PlayerState,
  ShowdownEntry,
} from "./engineTypes.js";
import {
  Glicko2RatingEngine,
  type PlayerRating,
  type SngResult,
} from "../rating/glicko2.js";
import { botBrain } from "./botBrain.js";
import {
  formatEvaluatedHand,
  resolveShowdownWinners,
} from "./handEvaluator.js";
import {
  resolvePersonality,
  saveHandHistory,
  type HandHistoryAction,
  type HandHistoryShowdown,
} from "../shared/logger.js";
import type {
  ActionBroadcast,
  EngineIO,
  PlayerAction,
  RequestActionPayload,
  ShowdownResultPayload,
  ShowdownWinnerPayload,
} from "./types.js";

export type {
  ActionBroadcast,
  EngineIO,
  PlayerAction,
  PlayerActionType,
  RequestActionPayload,
} from "./types.js";

export type { GameStatus, LobbyPlayer } from "./engineTypes.js";

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

export const DEFAULT_LOBBY: LobbyPlayer[] = [
  { seat: 1, id: "user-player", isBot: false },
  { seat: 2, id: "bot-tight", isBot: true },
  { seat: 3, id: "bot-casual", isBot: true },
  { seat: 4, id: "bot-whale", isBot: true },
  { seat: 5, id: "bot-casual-2", isBot: true },
  { seat: 6, id: "bot-whale-2", isBot: true },
];

function createConsoleIO(): EngineIO {
  return {
    requestAction: async (ctx) => {
      if (ctx.toCall === 0) return { action: "CALL" };
      return { action: "CALL" };
    },
    broadcastAction: (payload) => {
      console.log(
        `  [액션] 시트 ${payload.seat} ${payload.action}` +
          (payload.amount !== undefined ? ` ${payload.amount}` : "") +
          ` | 팟 ${payload.pot}`,
      );
    },
  };
}

export class GameEngine {
  private readonly dealer = new Dealer();
  private readonly potManager = new PotManager();
  private readonly ratingEngine = new Glicko2RatingEngine();
  private readonly io: EngineIO;
  private readonly gameId: string;

  private status: GameStatus = "WAITING";
  private handNumber = 0;
  private buttonSeat = 1;
  private handSbSeat = 1;
  private handBbSeat = 2;
  private players: PlayerState[] = [];
  private readonly playerBySeat = new Map<number, PlayerState>();
  private handBets: Record<number, number> = {};
  private streetBets: Record<number, number> = {};
  private currentBet = 0;
  private board: { flop: Card[]; turn: Card; river: Card } | null = null;
  private minRaiseSize = 20;
  private bustResults: SngResult[] = [];
  private playerRatings = new Map<string, PlayerRating>();
  private handActionLog: HandHistoryAction[] = [];
  private stackBeforeHand: Record<number, number> = {};
  private lastShowdownResult: HandHistoryShowdown | null = null;

  constructor(
    lobby: LobbyPlayer[] = DEFAULT_LOBBY,
    io: EngineIO = createConsoleIO(),
    gameId = "local",
  ) {
    this.io = io;
    this.gameId = gameId;
    this.initFromLobby(lobby);
  }

  public getStatus(): GameStatus {
    return this.status;
  }

  public getGameId(): string {
    return this.gameId;
  }

  public getHandNumber(): number {
    return this.handNumber;
  }

  public getBlindLevel(): number {
    return this.resolveBlindLevel(this.handNumber);
  }

  public getAlivePlayers(): PlayerState[] {
    return this.players.filter((p) => !p.eliminated);
  }

  /** 스트리트별 공개 보드 카드 (PREFLOP = []) */
  public getVisibleBoard(street: string): string[] {
    if (!this.board) return [];
    const { flop, turn, river } = this.board;
    switch (street) {
      case "FLOP":
        return [...flop];
      case "TURN":
        return [...flop, turn];
      case "RIVER":
      case "SHOWDOWN":
        return [...flop, turn, river];
      default:
        return [];
    }
  }

  /** 유저 시트 홀 카드만 반환 (봇 카드는 빈 배열) */
  public getHoleCardsForHumanSeat(seat: number): string[] {
    const player = this.playerBySeat.get(seat);
    if (!player || player.isBot || !player.inHand) return [];
    return [...player.holeCards];
  }

  public getLobbySnapshot(): Array<{
    seat: number;
    id: string;
    isBot: boolean;
    chips: number;
    eliminated: boolean;
    sitOut: boolean;
  }> {
    return this.players.map((p) => ({
      seat: p.seat,
      id: p.id,
      isBot: p.isBot,
      chips: p.chips,
      eliminated: p.eliminated,
      sitOut: p.sitOut,
    }));
  }

  /** 실시간 멀티플레이어 게임 루프 */
  public async runGame(): Promise<void> {
    console.log(`\n========== SNG 시작 [${this.gameId}] ==========\n`);
    this.status = "WAITING";

    while (this.getAlivePlayers().length > 1) {
      await this.playHand();
      this.logHandSummary();
    }

    const winner = this.getAlivePlayers()[0];
    if (!winner) {
      throw new Error("우승자를 찾을 수 없습니다.");
    }

    this.status = "FINISHED";
    console.log("\n========== 게임 종료 (FINISHED) ==========");
    console.log(
      `🏆 최종 우승: ${this.formatPlayerLabel(winner)} (${winner.chips} 칩)\n`,
    );

    const finalResults = this.buildFinalResults(winner);
    this.logFinalStandings(finalResults);
    this.settleRatings(finalResults);
  }

  /** CLI 전용: 콘솔 IO로 빠른 시뮬레이션 */
  public runSimulation(): void {
    void this.runGame();
  }

  private initFromLobby(lobby: LobbyPlayer[]): void {
    if (lobby.length !== TABLE_SIZE) {
      throw new Error("6인 SNG는 정확히 6명의 참가자가 필요합니다.");
    }

    this.bustResults = [];
    this.playerRatings = new Map();
    this.playerBySeat.clear();

    this.players = lobby.map((entry) => {
      if (!entry.isBot) {
        this.playerRatings.set(entry.id, {
          id: entry.id,
          rating: 1500,
          rd: 350,
          sigma: 0.06,
        });
      }
      const player: PlayerState = {
        seat: entry.seat,
        id: entry.id,
        isBot: entry.isBot,
        socketId: entry.socketId,
        chips: STARTING_CHIPS,
        inHand: false,
        eliminated: false,
        folded: false,
        allIn: false,
        sitOut: false,
        holeCards: [],
      };
      this.playerBySeat.set(player.seat, player);
      return player;
    });
  }

  private formatPlayerLabel(player: PlayerState): string {
    const role = player.isBot ? "봇" : "유저";
    return `시트 ${player.seat} [${role}] (${player.id})`;
  }

  private recordBust(player: PlayerState): void {
    const rank = 6 - this.bustResults.length;
    this.bustResults.push({ id: player.id, rank, isBot: player.isBot });
    console.log(`  📉 최종 ${rank}위 확정: ${this.formatPlayerLabel(player)}`);
  }

  private buildFinalResults(winner: PlayerState): SngResult[] {
    return [
      { id: winner.id, rank: 1, isBot: winner.isBot },
      ...[...this.bustResults].reverse(),
    ].sort((a, b) => a.rank - b.rank);
  }

  private logFinalStandings(finalResults: SngResult[]): void {
    console.log("  【SNG 최종 순위】");
    for (const result of finalResults) {
      const role = result.isBot ? "봇" : "유저";
      console.log(`    ${result.rank}위  ${result.id} (${role})`);
    }
    console.log("");
  }

  private settleRatings(finalResults: SngResult[]): void {
    const ratingsBefore = new Map<string, PlayerRating>();
    for (const [id, rating] of this.playerRatings) {
      ratingsBefore.set(id, { ...rating });
    }

    const updated = this.ratingEngine.updateSngRatings(
      finalResults,
      this.playerRatings,
    );

    for (const rating of updated) {
      this.playerRatings.set(rating.id, rating);
    }

    console.log("\n★ SNG 종료 최종 레이팅 결과 ★\n");
    for (const result of finalResults) {
      if (result.isBot) continue;
      const before = ratingsBefore.get(result.id);
      const after = updated.find((r) => r.id === result.id);
      if (!before || !after) continue;
      const delta = after.rating - before.rating;
      console.log(
        `  ${result.rank}위 ${result.id}: ${before.rating.toFixed(1)} → ${after.rating.toFixed(1)} (${delta >= 0 ? "+" : ""}${delta.toFixed(1)})`,
      );
    }
    console.log("");
  }

  private resolveBlindLevel(handNumber: number): number {
    if (handNumber <= 0) return 1;
    const level = Math.floor((handNumber - 1) / HANDS_PER_BLIND_LEVEL) + 1;
    return Math.min(level, BLIND_TABLE.length);
  }

  private getBlinds(): { sb: number; bb: number } {
    return BLIND_TABLE[this.resolveBlindLevel(this.handNumber) - 1]!;
  }

  private getPlayer(seat: number): PlayerState {
    const player = this.playerBySeat.get(seat);
    if (!player) throw new Error(`시트 ${seat} 플레이어 없음`);
    return player;
  }

  private toShowdownEntries(players: PlayerState[]): ShowdownEntry[] {
    return players.map((p) => ({
      seat: p.seat,
      id: p.id,
      holeCards: [...p.holeCards],
    }));
  }

  private buildBroadcast(
    seat: number,
    street: GameStatus,
    overrides: Partial<ActionBroadcast> = {},
  ): ActionBroadcast {
    const player = this.getPlayer(seat);
    return {
      gameId: this.gameId,
      seat,
      playerId: player.id,
      action: "CALL",
      pot: this.getPot(),
      chips: player.chips,
      currentBet: this.currentBet,
      street,
      handNumber: this.handNumber,
      board: this.getVisibleBoard(street),
      currentTurnSeat: seat,
      streetBets: this.getStreetBetsSnapshot(),
      highestBet: this.currentBet,
      buttonSeat: this.buttonSeat,
      sbSeat: this.handSbSeat,
      bbSeat: this.handBbSeat,
      blinds: this.getBlinds(),
      ...overrides,
    };
  }

  private async finishHandEarly(): Promise<void> {
    await this.finishHandByFolds();
    this.eliminateBustedPlayers();
    this.advanceButton();
  }

  private advanceButton(): void {
    this.buttonSeat = nextSeatClockwise(
      this.buttonSeat,
      this.getActiveSeats(),
    );
  }

  private getActiveSeats(): number[] {
    return orderSeatsClockwise(
      this.players.filter((p) => !p.eliminated).map((p) => p.seat),
    );
  }

  private getPot(): number {
    return Object.values(this.handBets).reduce((sum, v) => sum + v, 0);
  }

  private getToCall(seat: number): number {
    return Math.max(0, this.currentBet - (this.streetBets[seat] ?? 0));
  }

  private getPlayersInHand(): PlayerState[] {
    return this.players.filter(
      (p) => p.inHand && !p.folded && !p.eliminated,
    );
  }

  private getPlayersWhoCanAct(): PlayerState[] {
    return this.getPlayersInHand().filter((p) => !p.allIn && p.chips > 0);
  }

  private countNotFolded(): number {
    return this.getPlayersInHand().length;
  }

  private getFoldedSeats(): Set<number> {
    return new Set(
      this.players.filter((p) => p.folded).map((p) => p.seat),
    );
  }

  private getMinRaiseTo(): number {
    const { bb } = this.getBlinds();
    if (this.currentBet === 0) return bb;
    return this.currentBet + this.minRaiseSize;
  }

  private getMaxRaiseTo(seat: number): number {
    const player = this.getPlayer(seat);
    const streetBet = this.streetBets[seat] ?? 0;
    return streetBet + player.chips;
  }

  private canRaise(seat: number): boolean {
    const player = this.getPlayer(seat);
    if (player.chips <= 0) return false;
    const streetBet = this.streetBets[seat] ?? 0;
    return streetBet + player.chips > this.currentBet;
  }

  /** 잔고 이내·올인 포함 액션 정규화 */
  private normalizeAction(
    seat: number,
    action: PlayerAction,
  ): PlayerAction | null {
    const player = this.getPlayer(seat);
    const toCall = this.getToCall(seat);
    const streetBet = this.streetBets[seat] ?? 0;
    const minRaiseTo = this.getMinRaiseTo();
    const maxRaiseTo = this.getMaxRaiseTo(seat);

    if (action.action === "FOLD") return action;

    if (action.action === "CALL") {
      if (toCall === 0) return action;
      if (player.chips <= 0) return null;
      return action;
    }

    if (action.action === "RAISE") {
      if (!this.canRaise(seat)) return null;

      let raiseTo = action.amount ?? minRaiseTo;
      raiseTo = Math.max(raiseTo, minRaiseTo);
      raiseTo = Math.min(raiseTo, maxRaiseTo);

      const need = raiseTo - streetBet;
      if (need <= 0) return null;

      if (raiseTo < minRaiseTo && maxRaiseTo < minRaiseTo) {
        return need >= toCall || maxRaiseTo > streetBet
          ? { action: "RAISE", amount: maxRaiseTo }
          : { action: "CALL" };
      }

      return { action: "RAISE", amount: raiseTo };
    }

    return null;
  }

  private fallbackAction(seat: number): PlayerAction {
    const player = this.getPlayer(seat);
    const toCall = this.getToCall(seat);
    if (toCall === 0) return { action: "CALL" };
    if (player.chips > 0) return { action: "CALL" };
    return { action: "FOLD" };
  }

  private getSeatsInHand(): number[] {
    return orderSeatsClockwise(
      this.getPlayersInHand().map((p) => p.seat),
    );
  }

  private getSeatsWhoCanAct(): number[] {
    return orderSeatsClockwise(
      this.getPlayersWhoCanAct().map((p) => p.seat),
    );
  }

  private canTakeAction(seat: number): boolean {
    const player = this.getPlayer(seat);
    return (
      player.inHand &&
      !player.folded &&
      !player.eliminated &&
      !player.allIn &&
      player.chips > 0
    );
  }

  /** 폴드·올인 플레이어를 건너뛰고 다음 액션 가능 시트 */
  private moveToNextActor(currentSeat: number): number {
    const seats = this.getSeatsInHand();
    if (seats.length === 0) return currentSeat;

    let seat = currentSeat;
    for (let i = 0; i < seats.length; i++) {
      seat = nextSeatClockwise(seat, seats);
      if (this.canTakeAction(seat)) return seat;
    }
    return currentSeat;
  }

  private getStreetBetsSnapshot(): Record<number, number> {
    return { ...this.streetBets };
  }

  private allPlayersMatched(): boolean {
    return this.getPlayersInHand().every(
      (p) =>
        p.allIn || (this.streetBets[p.seat] ?? 0) === this.currentBet,
    );
  }

  private isBettingRoundComplete(actedSinceRaise: ReadonlySet<number>): boolean {
    if (this.countNotFolded() <= 1) return true;
    if (!this.allPlayersMatched()) return false;

    const canAct = this.getSeatsWhoCanAct();
    if (canAct.length === 0) return true;

    return canAct.every((seat) => actedSinceRaise.has(seat));
  }

  /** anchor 좌석 다음부터 시계 방향으로 첫 액션 가능 플레이어 */
  private getFirstActorAfter(anchorSeat: number, seats: number[]): number {
    const ordered = orderSeatsClockwise(seats);
    if (ordered.length === 0) return anchorSeat;

    let seat = anchorSeat;
    for (let i = 0; i < ordered.length; i++) {
      seat = nextSeatClockwise(seat, ordered);
      if (this.canTakeAction(seat)) return seat;
    }
    return ordered[0]!;
  }

  private async playHand(): Promise<void> {
    const activeSeats = this.getActiveSeats();
    if (activeSeats.length <= 1) {
      this.status = "FINISHED";
      return;
    }

    this.handNumber += 1;
    this.handBets = {};
    this.streetBets = {};
    this.currentBet = 0;
    this.board = null;

    for (const p of this.players) {
      p.folded = false;
      p.allIn = false;
      p.holeCards = [];
      if (p.eliminated || p.chips <= 0) {
        p.inHand = false;
        p.sitOut = false;
        continue;
      }
      if (p.sitOut) {
        p.inHand = false;
        p.sitOut = false;
        console.log(
          `  💤 시트 ${p.seat} sit-out (1핸드 스킵) — 다음 핸드부터 복귀`,
        );
        continue;
      }
      p.inHand = true;
    }

    const { sb, bb } = this.getBlinds();
    const handSeats = orderSeatsClockwise(
      activeSeats.filter((s) => this.getPlayer(s).inHand),
    );
    if (handSeats.length < 2) {
      console.log(
        `  ⚠️ 핸드 #${this.handNumber} — 참가 가능 ${handSeats.length}명, 스킵`,
      );
      this.advanceButton();
      return;
    }

    const blindButton = resolveButtonForBlinds(this.buttonSeat, handSeats);
    const { sbSeat, bbSeat } = assignBlinds(
      blindButton,
      handSeats,
      handSeats.length,
    );
    this.handSbSeat = sbSeat;
    this.handBbSeat = bbSeat;

    const deal = this.dealer.dealNewHand(handSeats);
    for (const seat of handSeats) {
      this.getPlayer(seat).holeCards = deal.playerCards[seat] ?? [];
    }
    this.board = deal.burnAndBoard;

    this.beginHandHistoryCapture();

    console.log(
      `\n--- 핸드 #${this.handNumber} | BTN ${this.buttonSeat} | SB ${sbSeat} | BB ${bbSeat} ---`,
    );

    this.io.onHandStarted?.({
      gameId: this.gameId,
      handNumber: this.handNumber,
      street: "PREFLOP",
      board: this.getVisibleBoard("PREFLOP"),
      buttonSeat: this.buttonSeat,
      sbSeat: this.handSbSeat,
      bbSeat: this.handBbSeat,
      blinds: { sb, bb },
      seatsInHand: handSeats,
    });

    try {
      this.status = "PREFLOP";
      this.minRaiseSize = bb;
      await this.postBlind(sbSeat, sb);
      await this.postBlind(bbSeat, bb);

      const preflopFirst = this.getFirstActorAfter(
        anchorSeatForPreflopFirstAct(bbSeat),
        handSeats,
      );
      const preflopDone = await this.runBettingRound(
        "PREFLOP",
        preflopFirst,
        NEXT_STREET.PREFLOP,
      );
      if (preflopDone) {
        await this.finishHandEarly();
        return;
      }

      for (const status of POSTFLOP_STREETS) {
        if (this.countNotFolded() <= 1) break;
        this.status = status;
        this.minRaiseSize = this.getBlinds().bb;

        const firstActor = this.getFirstActorAfter(
          anchorSeatForPostflopFirstAct(this.buttonSeat),
          this.getSeatsInHand(),
        );
        const ended = await this.runBettingRound(
          status,
          firstActor,
          NEXT_STREET[status],
        );
        if (ended) {
          await this.finishHandEarly();
          return;
        }
      }

      this.status = "SHOWDOWN";
      await this.resolveShowdown();
      this.eliminateBustedPlayers();
      this.advanceButton();
    } finally {
      await this.persistHandHistory();
    }
  }

  private beginHandHistoryCapture(): void {
    this.handActionLog = [];
    this.lastShowdownResult = null;
    this.stackBeforeHand = {};

    for (const player of this.players) {
      if (player.inHand) {
        this.stackBeforeHand[player.seat] = player.chips;
      }
    }
  }

  private recordHandAction(
    seat: number,
    street: GameStatus,
    action: PlayerAction,
    amount = 0,
  ): void {
    const player = this.getPlayer(seat);
    this.handActionLog.push({
      seat,
      player_id: player.id,
      round: street,
      action: action.action,
      amount,
      pot_after: this.getPot(),
    });
  }

  private async persistHandHistory(): Promise<void> {
    const folded = this.getFoldedSeats();
    const pots = this.potManager.calculatePots(this.handBets, folded);
    const { sb, bb } = this.getBlinds();
    const level = this.getBlindLevel();

    const participants = Object.keys(this.stackBeforeHand).map((seatKey) => {
      const seat = Number(seatKey);
      const player = this.getPlayer(seat);
      return {
        seat,
        player_id: player.id,
        personality: resolvePersonality(player),
      };
    });

    await saveHandHistory({
      hand_id: `sng-${this.gameId}-${this.handNumber}`,
      blind_level: { level, sb, bb },
      players: participants,
      stack_before: { ...this.stackBeforeHand },
      current_pot: {
        main_pot: pots.mainPot,
        side_pot_1: pots.sidePot1,
      },
      actions: [...this.handActionLog],
      showdown_results: this.lastShowdownResult,
    });
  }

  private async closeBettingRound(
    closedStreet: GameStatus,
    nextStreet?: GameStatus,
  ): Promise<void> {
    const pot = this.getPot();
    this.streetBets = {};
    this.currentBet = 0;

    const boardStreet = nextStreet ?? closedStreet;
    this.emitRoundClosed(closedStreet, boardStreet, pot);
    console.log(
      `  ✓ ${closedStreet} 베팅 종료 → 팟 ${pot} | 다음 ${boardStreet}`,
    );
  }

  private emitRoundClosed(
    _closedStreet: GameStatus,
    boardStreet: GameStatus,
    pot: number,
  ): void {
    this.io.broadcastAction(
      this.buildBroadcast(this.buttonSeat, boardStreet, {
        action: "CALL",
        amount: 0,
        pot,
        currentBet: 0,
        roundClosed: true,
        streetBets: {},
        highestBet: 0,
      }),
    );
  }

  private async postBlind(seat: number, amount: number): Promise<void> {
    const player = this.getPlayer(seat);
    const pay = Math.min(amount, player.chips);
    this.commitChips(seat, pay);
    this.currentBet = Math.max(this.currentBet, this.streetBets[seat] ?? 0);
    if (player.chips === 0) player.allIn = true;
    this.recordHandAction(seat, "PREFLOP", { action: "CALL" }, pay);
    this.emitActionBroadcast(seat, { action: "CALL" }, pay, "PREFLOP");
    console.log(`  블라인드: 시트 ${seat} → ${pay}`);
  }

  private async runBettingRound(
    street: GameStatus,
    firstSeat: number,
    nextStreet?: GameStatus,
  ): Promise<boolean> {
    let actedSinceRaise = new Set<number>();
    let seat = this.canTakeAction(firstSeat)
      ? firstSeat
      : this.moveToNextActor(firstSeat);

    const finishRound = async (foldWin: boolean): Promise<boolean> => {
      await this.closeBettingRound(street, nextStreet);
      return foldWin;
    };

    for (let guard = 0; guard < BETTING_ROUND_GUARD; guard++) {
      if (this.countNotFolded() <= 1) return finishRound(true);
      if (this.isBettingRoundComplete(actedSinceRaise)) return finishRound(false);

      if (!this.canTakeAction(seat)) {
        seat = this.moveToNextActor(seat);
        continue;
      }

      const action = await this.promptAction(seat, street);
      actedSinceRaise.add(seat);
      if (action.action === "RAISE") actedSinceRaise = new Set([seat]);

      if (this.countNotFolded() <= 1) return finishRound(true);
      if (this.isBettingRoundComplete(actedSinceRaise)) return finishRound(false);

      seat = this.moveToNextActor(seat);
    }

    console.log(`  ⚠️ ${street} 베팅 라운드 가드 한도 — 강제 종료`);
    return finishRound(false);
  }

  private async promptAction(
    seat: number,
    street: GameStatus,
  ): Promise<PlayerAction> {
    const player = this.getPlayer(seat);

    if (!this.canTakeAction(seat)) {
      throw new Error(
        `시트 ${seat}에게 request_action이 전달됨 (폴드/올인/제외 상태)`,
      );
    }
    const toCall = this.getToCall(seat);
    const minRaise = this.getMinRaiseTo();
    const currentStreetBet = this.streetBets[seat] ?? 0;
    const maxRaiseTo = this.getMaxRaiseTo(seat);

    this.emitTurnSignal(seat, street);

    if (player.isBot) {
      let action = botBrain(player.id, {
        toCall,
        minRaise,
        maxRaiseTo,
        pot: this.getPot(),
        chips: player.chips,
        street,
      });
      const normalized = this.normalizeAction(seat, action);
      if (!normalized) {
        action = this.fallbackAction(seat);
      } else {
        action = normalized;
      }
      await sleep(BOT_ACTION_DELAY_MS);
      await this.applyAction(seat, action, street);
      return action;
    }

    const payload: RequestActionPayload = {
      gameId: this.gameId,
      seat,
      playerId: player.id,
      street,
      handNumber: this.handNumber,
      toCall,
      minRaise,
      maxRaiseTo,
      currentStreetBet,
      pot: this.getPot(),
      chips: player.chips,
      timeoutMs: ACTION_TIMEOUT_MS,
      canCheck: toCall === 0,
      canRaise: this.canRaise(seat),
      board: this.getVisibleBoard(street),
      holeCards: this.getHoleCardsForHumanSeat(seat),
      currentTurnSeat: seat,
    };

    const action = await this.io.requestAction(payload);
    await this.applyAction(seat, action, street);
    return action;
  }

  public markSitOut(seat: number): void {
    const player = this.getPlayer(seat);
    player.sitOut = true;
    console.log(`  ⏱️ 시트 ${seat} 타임아웃 → 다음 핸드 1회 sit-out`);
  }

  private async applyAction(
    seat: number,
    action: PlayerAction,
    street: GameStatus,
  ): Promise<void> {
    const player = this.getPlayer(seat);
    if (!player.inHand || player.folded) return;

    const normalized = this.normalizeAction(seat, action);
    if (!normalized) {
      console.log(
        `  ⚠️ 시트 ${seat} ${action.action} 거부 → 폴백 액션`,
      );
      action = this.fallbackAction(seat);
    } else {
      action = normalized;
    }

    const toCall = this.getToCall(seat);
    let applied: PlayerAction = action;
    let appliedAmount: number | undefined;

    switch (action.action) {
      case "FOLD":
        player.folded = true;
        break;

      case "CALL": {
        const pay = Math.min(toCall, player.chips);
        this.commitChips(seat, pay);
        appliedAmount = pay;
        break;
      }

      case "RAISE": {
        const raiseTo = action.amount!;
        const prevBet = this.currentBet;
        const need = raiseTo - (this.streetBets[seat] ?? 0);
        const pay = Math.min(need, player.chips);
        this.commitChips(seat, pay);
        const newStreetBet = this.streetBets[seat] ?? 0;
        if (newStreetBet > prevBet) {
          this.minRaiseSize = Math.max(this.minRaiseSize, newStreetBet - prevBet);
        }
        appliedAmount = pay;
        applied = { action: "RAISE", amount: newStreetBet };
        break;
      }
    }

    this.recordHandAction(seat, street, applied, appliedAmount ?? 0);
    this.emitActionBroadcast(seat, applied, appliedAmount, street);
  }

  private commitChips(seat: number, amount: number): void {
    if (amount <= 0) return;
    const player = this.getPlayer(seat);
    const pay = Math.min(amount, player.chips);
    if (pay <= 0) return;

    player.chips -= pay;
    this.streetBets[seat] = (this.streetBets[seat] ?? 0) + pay;
    this.handBets[seat] = (this.handBets[seat] ?? 0) + pay;

    if (this.streetBets[seat]! > this.currentBet) {
      this.currentBet = this.streetBets[seat]!;
    }

    if (player.chips === 0) {
      player.allIn = true;
    }
  }

  private emitTurnSignal(seat: number, street: GameStatus): void {
    this.io.broadcastAction(
      this.buildBroadcast(seat, street, {
        action: "CALL",
        amount: 0,
        pendingTurn: true,
      }),
    );
  }

  private distributeSidePots(
    players: PlayerState[],
    boardCards: string[],
  ): {
    awards: Map<number, number>;
    winnerLabels: Map<number, string>;
  } {
    const folded = this.getFoldedSeats();
    const structure = this.potManager.buildSidePots(this.handBets, folded);
    const awards = new Map<number, number>();
    const winnerLabels = new Map<number, string>();

    for (const pot of structure.pots) {
      const eligible = players.filter((p) =>
        pot.eligibleSeats.includes(p.seat),
      );
      if (eligible.length === 0) continue;

      const showdown = resolveShowdownWinners(
        this.toShowdownEntries(eligible),
        boardCards,
      );

      const winnerCount = showdown.winners.length;
      const share = Math.floor(pot.amount / winnerCount);
      let leftover = pot.amount - share * winnerCount;

      const sortedWinners = [...showdown.winners].sort(
        (a, b) => a.seat - b.seat,
      );
      for (const w of sortedWinners) {
        awards.set(w.seat, (awards.get(w.seat) ?? 0) + share);
        const evalHand = showdown.evaluations.get(w.seat);
        if (evalHand) {
          winnerLabels.set(w.seat, formatEvaluatedHand(evalHand));
        }
      }
      if (leftover > 0 && sortedWinners[0]) {
        awards.set(
          sortedWinners[0].seat,
          (awards.get(sortedWinners[0].seat) ?? 0) + leftover,
        );
      }
    }

    return { awards, winnerLabels };
  }

  private async emitShowdownResult(result: ShowdownResultPayload): Promise<void> {
    const boardStreet: GameStatus = "SHOWDOWN";
    const totalAwarded = result.winners.reduce((s, w) => s + w.amountWon, 0);

    this.io.broadcastAction(
      this.buildBroadcast(this.buttonSeat, boardStreet, {
        action: "CALL",
        amount: 0,
        pot: 0,
        currentBet: 0,
        street: boardStreet,
        board: this.getVisibleBoard(boardStreet),
        streetBets: {},
        highestBet: 0,
        showdownResult: result,
      }),
    );

    const summary = result.winners
      .map(
        (w) =>
          `시트 ${w.seat} ${w.handLabel} (+${w.amountWon})`,
      )
      .join(" | ");
    console.log(
      `  🏆 ${result.endedByFold ? "폴드 승리" : "SHOWDOWN"} | ${summary} | 총 ${totalAwarded}`,
    );

    await sleep(SHOWDOWN_DISPLAY_MS);
  }

  private buildShowdownWinners(
    awards: Map<number, number>,
    winnerLabels: Map<number, string>,
    endedByFold: boolean,
    inHand: PlayerState[],
  ): ShowdownWinnerPayload[] {
    return [...awards.entries()]
      .sort(([a], [b]) => a - b)
      .map(([seat, amountWon]) => {
        const player = this.getPlayer(seat);
        return {
          seat,
          playerId: player.id,
          handLabel:
            winnerLabels.get(seat) ??
            (endedByFold ? "Win by Fold" : "Winner"),
          amountWon,
          chips: player.chips,
          holeCards: [...player.holeCards],
        };
      });
  }

  private emitActionBroadcast(
    seat: number,
    action: PlayerAction,
    amount: number | undefined,
    street: GameStatus,
  ): void {
    this.io.broadcastAction(
      this.buildBroadcast(seat, street, {
        action: action.action,
        amount,
      }),
    );
  }

  private async finishHandByFolds(): Promise<void> {
    const remaining = this.getPlayersInHand();
    if (remaining.length !== 1) return;

    const winner = remaining[0]!;
    const totalPot = this.getPot();
    const folded = this.getFoldedSeats();
    const pots = this.potManager.calculatePots(this.handBets, folded);

    this.lastShowdownResult = {
      board: this.board,
      hole_cards: Object.fromEntries(
        remaining.map((p) => [p.seat, [...p.holeCards]]),
      ),
      pot_distribution: {
        main_pot: pots.mainPot,
        side_pot_1: pots.sidePot1,
        winner_seat: winner.seat,
        winner_id: winner.id,
        total_awarded: totalPot,
      },
      ended_by_fold: true,
    };

    winner.chips += totalPot;

    const winnerLabels = new Map<number, string>([
      [winner.seat, "Win by Fold"],
    ]);
    const awards = new Map<number, number>([[winner.seat, totalPot]]);

    await this.emitShowdownResult({
      endedByFold: true,
      winners: this.buildShowdownWinners(awards, winnerLabels, true, remaining),
      revealedHoleCards: {
        [winner.seat]: [...winner.holeCards],
      },
    });

  }

  private async resolveShowdown(): Promise<void> {
    const inHand = this.getPlayersInHand();
    if (!this.board || inHand.length === 0) return;

    const boardCards = [
      ...this.board.flop,
      this.board.turn,
      this.board.river,
    ];
    const folded = this.getFoldedSeats();
    const pots = this.potManager.calculatePots(this.handBets, folded);
    const { awards, winnerLabels } = this.distributeSidePots(inHand, boardCards);

    let totalAwarded = 0;
    for (const [seat, amount] of awards) {
      this.getPlayer(seat).chips += amount;
      totalAwarded += amount;
    }

    const revealedHoleCards = Object.fromEntries(
      inHand.map((p) => [p.seat, [...p.holeCards]]),
    );

    await this.emitShowdownResult({
      endedByFold: false,
      winners: this.buildShowdownWinners(
        awards,
        winnerLabels,
        false,
        inHand,
      ),
      revealedHoleCards,
    });

    const holeCards = Object.fromEntries(
      inHand.map((p) => [p.seat, [...p.holeCards]]),
    );

    const primaryWinner = [...awards.keys()].sort((a, b) => a - b)[0]!;
    const primaryPlayer = this.getPlayer(primaryWinner);

    this.lastShowdownResult = {
      board: this.board,
      hole_cards: holeCards,
      pot_distribution: {
        main_pot: pots.mainPot,
        side_pot_1: pots.sidePot1,
        winner_seat: primaryWinner,
        winner_id: primaryPlayer.id,
        total_awarded: totalAwarded,
      },
      ended_by_fold: false,
    };

    console.log(
      `  보드: ${this.board.flop.join(" ")} | ${this.board.turn} | ${this.board.river}`,
    );
  }

  private eliminateBustedPlayers(): void {
    const newlyBusted = this.players
      .filter((p) => !p.eliminated && p.chips <= 0)
      .sort((a, b) => a.seat - b.seat);

    for (const player of newlyBusted) {
      player.eliminated = true;
      player.inHand = false;
      console.log(`  💀 ${this.formatPlayerLabel(player)} 칩 아웃!`);
      this.recordBust(player);
    }
  }

  private logHandSummary(): void {
    const alive = this.getAlivePlayers();
    const { sb, bb } = this.getBlinds();
    console.log(`\n│ 핸드 #${this.handNumber} 종료 | Lv${this.getBlindLevel()} SB${sb}/BB${bb} | 생존 ${alive.length}명`);
    for (const p of alive) {
      console.log(`│   시트 ${p.seat}: ${p.chips}칩${p.sitOut ? " (sit-out)" : ""}`);
    }
  }
}

import { pathToFileURL } from "node:url";

const isDirectRun =
  typeof process !== "undefined" &&
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  const engine = new GameEngine();
  engine.runSimulation();
}
