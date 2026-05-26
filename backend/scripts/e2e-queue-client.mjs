import { io } from "socket.io-client";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";

const URL = "http://localhost:3000";
const HISTORY = path.join(process.cwd(), "hand_history.json");

const socket = io(URL, { transports: ["websocket", "polling"] });

let gameId = null;
let lastHandCount = 0;
let idleRounds = 0;

function log(msg) {
  console.log(`[e2e-client] ${msg}`);
}

async function handsForGame(id) {
  if (!existsSync(HISTORY)) return [];
  const arr = JSON.parse(await readFile(HISTORY, "utf-8"));
  return arr.filter((h) => h.hand_id?.startsWith(`sng-${id}-`));
}

socket.on("connect", () => {
  log(`connected → joinQueue (1회)`);
  socket.emit("joinQueue");
});

socket.on("queue_joined", (d) =>
  log(`queue_joined position=${d.position} waitMs=${d.waitMs}`),
);

socket.on("game_started", (d) => {
  gameId = d.gameId;
  log(`game_started seat=${d.seat} gameId=${gameId}`);
});

socket.on("request_action", (d) => {
  const action = { action: "CALL" };
  socket.emit("player_action", action);
});

socket.on("action_error", (e) => log(`action_error: ${e.message}`));

const poll = setInterval(async () => {
  if (!gameId) return;
  const hands = await handsForGame(gameId);
  if (hands.length > lastHandCount) {
    log(`hand_history +${hands.length - lastHandCount} (total ${hands.length})`);
    lastHandCount = hands.length;
    idleRounds = 0;
  } else {
    idleRounds += 1;
  }

  if (lastHandCount > 0 && idleRounds >= 4) {
    clearInterval(poll);
    const last = hands.at(-1);
    log(`=== 완료: ${hands.length}핸드 기록 ===`);
    log(`last: ${last.hand_id} pot=${JSON.stringify(last.current_pot)}`);
    socket.disconnect();
    process.exit(0);
  }
}, 15000);

setTimeout(() => {
  clearInterval(poll);
  log("timeout 8min");
  socket.disconnect();
  process.exit(1);
}, 8 * 60 * 1000);
