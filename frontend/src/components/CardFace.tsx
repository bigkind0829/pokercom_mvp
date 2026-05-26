import { memo } from "react";

const SUITS: Record<string, { symbol: string; color: string }> = {
  s: { symbol: "♠", color: "#1a1a1a" },
  h: { symbol: "♥", color: "#e53935" },
  d: { symbol: "♦", color: "#e53935" },
  c: { symbol: "♣", color: "#1a1a1a" },
};

function parseCard(code: string) {
  if (!code || code.length < 2) return null;
  const rawRank = code.slice(0, -1).toUpperCase();
  const rank = rawRank === "T" ? "10" : rawRank;
  const suit = SUITS[code.slice(-1).toLowerCase()];
  if (!suit) return null;
  return { rank, suit: suit.symbol, color: suit.color };
}

type CardFaceProps = {
  code?: string;
  hidden?: boolean;
  small?: boolean;
};

function CardFaceComponent({ code, hidden = false, small = false }: CardFaceProps) {
  const w = small ? 44 : 56;
  const h = small ? 62 : 78;

  if (hidden) {
    return (
      <div
        style={{
          width: w,
          height: h,
          borderRadius: 6,
          background:
            "linear-gradient(135deg, #1e3a8a 0%, #312e81 50%, #1e3a8a 100%)",
          border: "2px solid #6366f1",
          boxShadow: "0 4px 12px rgba(0,0,0,0.45)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: small ? 18 : 22,
        }}
      >
        🂠
      </div>
    );
  }

  const parsed = code ? parseCard(code) : null;
  if (!parsed) {
    return (
      <div
        style={{
          width: w,
          height: h,
          borderRadius: 6,
          border: "2px dashed rgba(255,255,255,0.12)",
          background: "rgba(0,0,0,0.15)",
        }}
      />
    );
  }

  return (
    <div
      style={{
        width: w,
        height: h,
        borderRadius: 6,
        background: "linear-gradient(180deg, #fffef8 0%, #f5f0e6 100%)",
        border: "2px solid #ccc",
        boxShadow: "0 4px 12px rgba(0,0,0,0.35)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        fontWeight: 800,
        fontSize: small ? 16 : 20,
        color: parsed.color,
        lineHeight: 1.1,
      }}
    >
      <span>{parsed.rank}</span>
      <span style={{ fontSize: small ? 14 : 18 }}>{parsed.suit}</span>
    </div>
  );
}

export const CardFace = memo(CardFaceComponent);

export function toHoleCardTuple(cards: string[]): [string, string] | null {
  if (cards.length < 2 || !cards[0] || !cards[1]) return null;
  return [cards[0], cards[1]];
}
