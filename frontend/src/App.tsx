import { useMemo } from "react";
import { ActionBar } from "./components/ActionBar";
import { CardFace } from "./components/CardFace";
import { PlayerBet } from "./components/PlayerBet";
import { PlayerSeat } from "./components/PlayerSeat";
import { ShowdownBanner } from "./components/ShowdownBanner";
import { TablePot } from "./components/TablePot";
import { useGameSocket } from "./hooks/useGameSocket";
import { getBlindRoles } from "./utils/blindRoles";
import { betPosition, seatPosition } from "./utils/seatLayout";

export default function App() {
  const {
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
  } = useGameSocket();

  const sortedSeats = useMemo(() => {
    const list = Object.values(seats);
    if (mySeat === null) return list.sort((a, b) => a.seat - b.seat);
    if (mySeat === 1) return list.sort((a, b) => a.seat - b.seat);
    const order = [mySeat, ...([1, 2, 3, 4, 5, 6].filter((s) => s !== mySeat))];
    return list.sort(
      (a, b) => order.indexOf(a.seat) - order.indexOf(b.seat),
    );
  }, [seats, mySeat]);

  const myStreetBet =
    mySeat !== null ? (seats[mySeat]?.streetBet ?? 0) : 0;
  const showBettingSummary =
    !!gameId && street !== "WAITING" && street !== "SHOWDOWN";

  return (
    <div
      style={{
        minHeight: "100vh",
        background:
          "radial-gradient(ellipse at center, #1a2332 0%, #0d1117 55%, #050608 100%)",
        color: "#e8eaed",
        fontFamily: "'Segoe UI', system-ui, sans-serif",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "12px 24px",
          background: "rgba(0,0,0,0.45)",
          borderBottom: "1px solid rgba(255,255,255,0.08)",
          flexShrink: 0,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <span style={{ fontSize: 22, fontWeight: 700, letterSpacing: 1 }}>
            🃏 6-Max SNG
          </span>
          <span
            style={{
              fontSize: 12,
              padding: "4px 10px",
              borderRadius: 999,
              background: connected
                ? "rgba(34,197,94,0.2)"
                : "rgba(239,68,68,0.2)",
              color: connected ? "#86efac" : "#fca5a5",
              border: `1px solid ${connected ? "#22c55e" : "#ef4444"}`,
            }}
          >
            {connected ? "● LIVE" : "● OFFLINE"}
          </span>
        </div>

        <button
          type="button"
          onClick={joinQueue}
          disabled={!connected || !!gameId}
          style={{
            padding: "10px 28px",
            fontSize: 15,
            fontWeight: 700,
            border: "none",
            borderRadius: 8,
            cursor: connected && !gameId ? "pointer" : "not-allowed",
            background:
              connected && !gameId
                ? "linear-gradient(135deg, #f59e0b, #d97706)"
                : "#374151",
            color: "#fff",
            boxShadow:
              connected && !gameId
                ? "0 4px 20px rgba(245,158,11,0.4)"
                : "none",
          }}
        >
          대기열 입장 (Join Queue)
        </button>
      </header>

      <p
        style={{
          textAlign: "center",
          margin: "8px 0 0",
          fontSize: 13,
          color: "#94a3b8",
        }}
      >
        {queueInfo}
        {gameId &&
          ` · Game ${gameId.slice(0, 8)}… · Hand #${handNumber} · ${street}`}
        {blinds && ` · SB ${blinds.sb} / BB ${blinds.bb}`}
      </p>

      {showBettingSummary && myStreetBet > 0 && (
        <p
          style={{
            textAlign: "center",
            margin: "4px 0 0",
            fontSize: 12,
            color: "#fbbf24",
            fontWeight: 700,
          }}
        >
          내 베팅 {myStreetBet.toLocaleString()} · 팟 {pot.toLocaleString()}
        </p>
      )}

      <main
        style={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "16px 24px 100px",
          position: "relative",
        }}
      >
        <div
          style={{
            position: "relative",
            width: "min(920px, 95vw)",
            height: "min(520px, 70vh)",
          }}
        >
          <div
            style={{
              position: "absolute",
              left: "10%",
              top: "18%",
              width: "80%",
              height: "64%",
              borderRadius: "50%",
              background:
                "radial-gradient(ellipse at 40% 35%, #2d6a4f 0%, #1b4332 45%, #081c15 100%)",
              border: "6px solid #40916c",
              boxShadow:
                "inset 0 0 60px rgba(0,0,0,0.5), 0 0 40px rgba(27,67,50,0.6)",
            }}
          />

          <div
            style={{
              position: "absolute",
              left: "50%",
              top: "50%",
              transform: "translate(-50%, -50%)",
              textAlign: "center",
              zIndex: 2,
            }}
          >
            <div
              style={{
                display: "flex",
                gap: 8,
                justifyContent: "center",
                marginBottom: 12,
              }}
            >
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i}>
                  {board[i] ? (
                    <CardFace code={board[i]} />
                  ) : (
                    <div
                      style={{
                        width: 56,
                        height: 78,
                        borderRadius: 6,
                        border: "2px dashed rgba(255,255,255,0.15)",
                        background: "rgba(0,0,0,0.2)",
                      }}
                    />
                  )}
                </div>
              ))}
            </div>
            <TablePot pot={pot} blinds={blinds} />
          </div>

          {showdownResult && <ShowdownBanner result={showdownResult} />}

          {sortedSeats.map((player) => (
            <PlayerBet
              key={`bet-${player.seat}`}
              amount={player.streetBet}
              style={betPosition(player.seat - 1)}
            />
          ))}

          {sortedSeats.map((player) => (
            <PlayerSeat
              key={player.seat}
              player={player}
              style={seatPosition(player.seat - 1)}
              isMe={player.seat === mySeat}
              isTurn={player.seat === currentTurnSeat}
              holeCards={myHoleCards}
              revealedCards={revealedHoleCards[player.seat] ?? null}
              blindRoles={getBlindRoles(
                player.seat,
                buttonSeat,
                sbSeat,
                bbSeat,
              )}
            />
          ))}
        </div>
      </main>

      <div
        style={{
          position: "fixed",
          bottom: isMyTurn ? 160 : 16,
          left: "50%",
          transform: "translateX(-50%)",
          fontSize: 12,
          color: "#64748b",
          maxWidth: "90vw",
          textAlign: "center",
        }}
      >
        {statusLog}
      </div>

      {isMyTurn && pendingAction && (
        <ActionBar
          pendingAction={pendingAction}
          raiseAmount={raiseAmount}
          onRaiseChange={setRaiseAmount}
          onAction={sendAction}
        />
      )}
    </div>
  );
}
