import { memo } from "react";
import type { CSSProperties } from "react";
import { CardFace } from "./CardFace";
import type { SeatView } from "../types/game";
import { BLIND_ROLE_STYLE, type BlindRole } from "../utils/blindRoles";

type PlayerSeatProps = {
  player: SeatView;
  style: CSSProperties;
  isMe: boolean;
  isTurn: boolean;
  holeCards: [string, string] | null;
  revealedCards?: [string, string] | null;
  blindRoles?: BlindRole[];
};

function PlayerSeatComponent({
  player,
  style,
  isMe,
  isTurn,
  holeCards,
  revealedCards,
  blindRoles = [],
}: PlayerSeatProps) {
  const displayCards =
    revealedCards ?? (isMe && !player.isBot ? holeCards : null);
  const showFaceUp = revealedCards !== undefined && revealedCards !== null;

  return (
    <div style={{ ...style, zIndex: 3, width: 140 }}>
      {blindRoles.length > 0 && (
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            gap: 4,
            marginBottom: 6,
          }}
        >
          {blindRoles.map((role) => {
            const style = BLIND_ROLE_STYLE[role];
            const isDealer = role === "BTN";
            return (
              <span
                key={role}
                title={role === "BTN" ? "Dealer Button" : role}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  minWidth: isDealer ? 22 : 26,
                  height: 22,
                  padding: isDealer ? 0 : "0 5px",
                  borderRadius: isDealer ? "50%" : 6,
                  fontSize: isDealer ? 11 : 9,
                  fontWeight: 800,
                  background: style.bg,
                  color: style.color,
                  border: `1.5px solid ${style.border}`,
                  boxShadow: "0 2px 6px rgba(0,0,0,0.35)",
                }}
              >
                {style.label}
              </span>
            );
          })}
        </div>
      )}
      <div
        style={{
          background: player.isWinner
            ? "rgba(34,197,94,0.35)"
            : isTurn
              ? "rgba(245,158,11,0.28)"
              : "rgba(15,23,42,0.85)",
          border: player.isWinner
            ? "3px solid #22c55e"
            : isTurn
              ? "3px solid #fbbf24"
              : isMe
                ? "2px solid #38bdf8"
                : "1px solid rgba(255,255,255,0.12)",
          borderRadius: 12,
          padding: "10px 12px",
          boxShadow: player.isWinner
            ? "0 0 28px rgba(34,197,94,0.55), 0 8px 24px rgba(0,0,0,0.5)"
            : isTurn
              ? "0 0 24px rgba(251,191,36,0.65), 0 0 48px rgba(245,158,11,0.35), 0 8px 24px rgba(0,0,0,0.5)"
              : "0 8px 24px rgba(0,0,0,0.5)",
          opacity: player.folded || player.sittingOut ? 0.45 : 1,
          transition: "all 0.25s ease",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 6,
          }}
        >
          <span style={{ fontSize: 11, fontWeight: 700, color: "#94a3b8" }}>
            SEAT {player.seat}
          </span>
          <span
            style={{
              fontSize: 10,
              padding: "2px 6px",
              borderRadius: 4,
              background: player.isBot
                ? "rgba(139,92,246,0.3)"
                : "rgba(56,189,248,0.3)",
              color: player.isBot ? "#c4b5fd" : "#7dd3fc",
            }}
          >
            {player.isBot ? "BOT" : "YOU"}
          </span>
        </div>

        <div
          style={{
            fontSize: 11,
            color: "#64748b",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            marginBottom: 8,
          }}
        >
          {player.id.slice(0, 14)}
        </div>

        <div
          style={{
            display: "flex",
            gap: 4,
            justifyContent: "center",
            marginBottom: 8,
          }}
        >
          {showFaceUp || (isMe && !player.isBot) ? (
            <>
              <CardFace code={displayCards?.[0]} small />
              <CardFace code={displayCards?.[1]} small />
            </>
          ) : (
            <>
              <CardFace hidden small />
              <CardFace hidden small />
            </>
          )}
        </div>

        <div style={{ fontSize: 14, fontWeight: 700, color: "#fde047" }}>
          🪙 {player.chips.toLocaleString()}
        </div>
        {player.sittingOut && (
          <div
            style={{
              fontSize: 10,
              color: "#fca5a5",
              marginTop: 4,
              textAlign: "center",
              fontWeight: 700,
            }}
          >
            SIT OUT (1 HAND)
          </div>
        )}
        {player.lastAction && !player.sittingOut && (
          <div
            style={{
              fontSize: 10,
              color: "#86efac",
              marginTop: 4,
              textAlign: "center",
            }}
          >
            {player.lastAction}
          </div>
        )}
      </div>
    </div>
  );
}

export const PlayerSeat = memo(PlayerSeatComponent);
