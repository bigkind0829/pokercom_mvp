import { memo } from "react";
import type { PlayerActionType, RequestActionPayload } from "../types/game";

type ActionBarProps = {
  pendingAction: RequestActionPayload;
  raiseAmount: number;
  onRaiseChange: (value: number) => void;
  onAction: (action: PlayerActionType) => void;
};

function ActionBarComponent({
  pendingAction,
  raiseAmount,
  onRaiseChange,
  onAction,
}: ActionBarProps) {
  const isAllInCall =
    pendingAction.toCall > 0 && pendingAction.toCall >= pendingAction.chips;

  return (
    <div
      style={{
        position: "fixed",
        bottom: 0,
        left: 0,
        right: 0,
        padding: "16px 24px 24px",
        background: "linear-gradient(transparent, rgba(0,0,0,0.92))",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 12,
        zIndex: 100,
      }}
    >
      {pendingAction.canRaise && (
        <div
          style={{
            width: "min(520px, 90vw)",
            background: "rgba(15,23,42,0.9)",
            border: "1px solid rgba(255,255,255,0.12)",
            borderRadius: 12,
            padding: "12px 16px",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              marginBottom: 8,
              fontSize: 13,
              color: "#94a3b8",
            }}
          >
            <span>레이즈 금액 (Raise To)</span>
            <span style={{ color: "#fde047", fontWeight: 700 }}>
              🪙 {raiseAmount.toLocaleString()}
            </span>
          </div>
          <input
            type="range"
            min={pendingAction.minRaise}
            max={pendingAction.maxRaiseTo}
            step={1}
            value={raiseAmount}
            onChange={(e) => onRaiseChange(Number(e.target.value))}
            style={{ width: "100%", accentColor: "#16a34a" }}
          />
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              fontSize: 11,
              color: "#64748b",
              marginTop: 6,
            }}
          >
            <span>최소 {pendingAction.minRaise}</span>
            <span>최대 {pendingAction.maxRaiseTo}</span>
          </div>
          <input
            type="number"
            min={pendingAction.minRaise}
            max={pendingAction.maxRaiseTo}
            value={raiseAmount}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isNaN(v)) return;
              onRaiseChange(
                Math.min(
                  pendingAction.maxRaiseTo,
                  Math.max(pendingAction.minRaise, v),
                ),
              );
            }}
            style={{
              marginTop: 8,
              width: "100%",
              padding: "8px 10px",
              borderRadius: 8,
              border: "1px solid rgba(255,255,255,0.15)",
              background: "rgba(0,0,0,0.35)",
              color: "#e2e8f0",
              fontSize: 14,
            }}
          />
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "center", gap: 16 }}>
        <button
          type="button"
          onClick={() => onAction("FOLD")}
          style={{
            padding: "14px 36px",
            fontSize: 16,
            fontWeight: 800,
            border: "none",
            borderRadius: 10,
            cursor: "pointer",
            background: "linear-gradient(135deg, #dc2626, #991b1b)",
            color: "#fff",
            boxShadow: "0 4px 20px rgba(220,38,38,0.45)",
          }}
        >
          FOLD
        </button>
        <button
          type="button"
          onClick={() => onAction("CALL")}
          style={{
            padding: "14px 36px",
            fontSize: 16,
            fontWeight: 800,
            border: "none",
            borderRadius: 10,
            cursor: "pointer",
            background: "linear-gradient(135deg, #2563eb, #1d4ed8)",
            color: "#fff",
            boxShadow: "0 4px 20px rgba(37,99,235,0.45)",
          }}
        >
          {pendingAction.canCheck
            ? "CHECK"
            : isAllInCall
              ? `ALL-IN ${pendingAction.chips}`
              : `CALL ${pendingAction.toCall}`}
        </button>
        <button
          type="button"
          onClick={() => onAction("RAISE")}
          disabled={!pendingAction.canRaise}
          style={{
            padding: "14px 36px",
            fontSize: 16,
            fontWeight: 800,
            border: "none",
            borderRadius: 10,
            cursor: pendingAction.canRaise ? "pointer" : "not-allowed",
            background: pendingAction.canRaise
              ? "linear-gradient(135deg, #16a34a, #15803d)"
              : "#374151",
            color: "#fff",
            boxShadow: pendingAction.canRaise
              ? "0 4px 20px rgba(22,163,74,0.45)"
              : "none",
          }}
        >
          RAISE {raiseAmount}
        </button>
      </div>
    </div>
  );
}

export const ActionBar = memo(ActionBarComponent);
