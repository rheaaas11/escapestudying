import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const require = createRequire(import.meta.url);

function loadRoomPlanner() {
  const source = readFileSync("src/shared/roomPlanner.ts", "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const moduleShim = { exports: {} };

  new Function("exports", "require", "module", "__filename", "__dirname", output)(
    moduleShim.exports,
    require,
    moduleShim,
    "src/shared/roomPlanner.ts",
    "src/shared",
  );

  return moduleShim.exports;
}

test("physics generated rooms produce playable sequential question objects", () => {
  const { planGeneratedRoom } = loadRoomPlanner();
  const physicsRooms = JSON.parse(
    readFileSync("public/generatedPhysicsRoomsOpenAIRetrySmall.json", "utf8"),
  ).output.rooms;

  for (const room of physicsRooms) {
    const plannedRoom = planGeneratedRoom({
      ...room,
      roomStyle: "antigravity-space-lab",
    });

    assert.equal(plannedRoom.isSequential, true);
    assert.equal(plannedRoom.chainLength, 6);
    assert.equal(plannedRoom.allObstacles.length, 6);
    assert.equal(plannedRoom.roomZones.length >= 6, true);
    assert.equal(plannedRoom.finalObstacle.zoneDirection, "back");
    assert.ok(plannedRoom.obstacles[0].question.prompt.length > 10);
    assert.ok(plannedRoom.obstacles[0].question.acceptedAnswers.length > 0);
  }
});
