import type { RoomResult } from "./types";

export type { RoomResult } from "./types";

export type RoomResultStats = Omit<RoomResult, "playerName" | "completedAt"> &
  Partial<Pick<RoomResult, "completedAt">>;

export const ROOM_RESULT_FILE_NAME = "game-result.json";

export function createRoomResultExport(
  roomResult: RoomResultStats,
  playerName?: string,
): RoomResult {
  return {
    playerName: playerName?.trim() || undefined,
    roomId: roomResult.roomId,
    roomTheme: roomResult.roomTheme,
    status: roomResult.status,
    livesRemaining: roomResult.livesRemaining,
    guideCallsUsed: roomResult.guideCallsUsed,
    roomsCompleted: roomResult.roomsCompleted,
    inventory: roomResult.inventory,
    timeTakenSeconds: roomResult.timeTakenSeconds,
    completedAt: roomResult.completedAt ?? new Date().toISOString(),
  };
}

export function downloadRoomResultJson(
  roomResult: RoomResult,
  fileName = ROOM_RESULT_FILE_NAME,
) {
  if (
    typeof window === "undefined" ||
    typeof document === "undefined" ||
    typeof URL === "undefined" ||
    typeof URL.createObjectURL !== "function"
  ) {
    throw new Error("Room result export is only available in a browser.");
  }

  const blob = new Blob([JSON.stringify(roomResult, null, 2)], {
    type: "application/json",
  });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = objectUrl;
  link.download = fileName;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
}

export type GameResult = RoomResult;
export type GameResultStats = RoomResultStats;
export const GAME_RESULT_FILE_NAME = ROOM_RESULT_FILE_NAME;
export const createGameResultExport = createRoomResultExport;
export const downloadGameResultJson = downloadRoomResultJson;
