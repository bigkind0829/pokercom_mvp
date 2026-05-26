import { PokerHub } from "./PokerHub.js";
import { corsHeaders, resolveAllowedOrigin } from "./cors.js";

export { PokerHub };

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = resolveAllowedOrigin(
      request.headers.get("Origin"),
      env.FRONTEND_URL ?? "*",
    );

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return new Response(JSON.stringify({ ok: true }), {
        headers: {
          "Content-Type": "application/json",
          ...corsHeaders(origin),
        },
      });
    }

    if (url.pathname === "/ws" || url.pathname === "/") {
      const id = env.POKER_HUB.idFromName("global");
      const stub = env.POKER_HUB.get(id);
      const response = await stub.fetch(request);
      const headers = new Headers(response.headers);
      for (const [key, value] of Object.entries(corsHeaders(origin))) {
        headers.set(key, value);
      }
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
        webSocket: response.webSocket,
      });
    }

    return new Response("Not found", {
      status: 404,
      headers: corsHeaders(origin),
    });
  },
} satisfies ExportedHandler<Env>;

export interface Env {
  POKER_HUB: DurableObjectNamespace;
  FRONTEND_URL: string;
}
