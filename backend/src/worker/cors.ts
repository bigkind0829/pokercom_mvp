export function resolveAllowedOrigin(
  requestOrigin: string | null,
  configured: string,
): string {
  if (configured === "*") return "*";
  if (!requestOrigin) return configured.split(",")[0]?.trim() ?? "*";
  const allowed = configured.split(",").map((v) => v.trim());
  return allowed.includes(requestOrigin) ? requestOrigin : allowed[0] ?? "*";
}

export function corsHeaders(origin: string): HeadersInit {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}
