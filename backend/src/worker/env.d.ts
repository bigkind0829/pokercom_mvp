/// <reference types="@cloudflare/workers-types" />

interface Env {
  POKER_HUB: DurableObjectNamespace;
  FRONTEND_URL: string;
}
