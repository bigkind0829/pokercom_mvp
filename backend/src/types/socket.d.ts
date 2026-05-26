import "socket.io";

declare module "socket.io" {
  interface SocketData {
    inGame: boolean;
    gameId?: string;
    seat?: number;
  }
}
