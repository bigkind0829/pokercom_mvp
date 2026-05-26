export type BlindRole = "BTN" | "SB" | "BB";

export function getBlindRoles(
  seat: number,
  buttonSeat: number | null,
  sbSeat: number | null,
  bbSeat: number | null,
): BlindRole[] {
  if (buttonSeat === null) return [];
  const roles: BlindRole[] = [];
  if (seat === buttonSeat) roles.push("BTN");
  if (sbSeat !== null && seat === sbSeat) roles.push("SB");
  if (bbSeat !== null && seat === bbSeat) roles.push("BB");
  return roles;
}

export const BLIND_ROLE_STYLE: Record<
  BlindRole,
  { label: string; bg: string; color: string; border: string }
> = {
  BTN: {
    label: "D",
    bg: "linear-gradient(135deg, #fef08a, #eab308)",
    color: "#422006",
    border: "#ca8a04",
  },
  SB: {
    label: "SB",
    bg: "rgba(59,130,246,0.35)",
    color: "#bfdbfe",
    border: "#3b82f6",
  },
  BB: {
    label: "BB",
    bg: "rgba(239,68,68,0.35)",
    color: "#fecaca",
    border: "#ef4444",
  },
};
