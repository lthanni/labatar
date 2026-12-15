import { mkdtemp, readFile, rename, stat, writeFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it, vi } from "vite-plus/test";

const require = createRequire(import.meta.url);
const { repairRecordingReplayLinks } = require("../../electron/recording-replay-repair.cjs");
const { decodeReplayFields } = require("../../electron/replay-text.cjs");

it("repairs legacy Unicode links once using a unique match ID and matching characters", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "labatar-replay-repair-"));
  const videoPath = path.join(directory, "set.mp4");
  const manifestPath = videoPath + ".labatar.json";
  const diagnosticPath = path.join(directory, "recording-debug.log");
  const markerPath = path.join(directory, "repair-complete");
  const logPath = path.join(directory, "game-log.txt");
  const name = "$𝑻𝒊𝑳𝑳";
  const metadata = {
    player1Character: "Ozai",
    player2Character: "Aang",
    player1SteamId: "123",
  };
  const laterReplayPath = path.join(directory, "later.dlr");
  const manifest = {
    source: "automatic",
    stoppedAt: "2026-12-01T09:00:00.000Z",
    tags: ["keep"],
    replayPath: laterReplayPath,
    replay: { player1: "Later opponent" },
    games: [
      { matchId: "recover", metadata },
      { matchId: "wrong-character", metadata: { ...metadata, player1Character: "Zuko" } },
      { matchId: "ambiguous", metadata },
      { matchId: "conflicting-account", metadata: { ...metadata, player1SteamId: "456" } },
      { matchId: "later", metadata, replayPath: laterReplayPath },
    ],
    replays: [
      { matchId: "later", replayPath: laterReplayPath, replay: { player1: "Later opponent" } },
    ],
  };
  async function makeEvent(matchId: string, timestamp: string) {
    const bytes = Buffer.from(`${timestamp} ${name}.dlr`);
    const fileName = new TextDecoder("windows-1252").decode(bytes);
    await writeFile(
      path.join(directory, fileName),
      `ReplayInfo_P1Name = ${name}\nReplayInfo_P2Name = Me\nP1 = Ozai\nP2 = Aang\n`,
    );
    return {
      event: "watcher-replay-detected",
      logPath,
      matchId,
      replayPath: path.join(directory, bytes.toString("latin1")),
      fileName,
    };
  }

  try {
    await writeFile(videoPath, "original recording");
    const before = await stat(videoPath);
    const original = JSON.stringify(manifest);
    await writeFile(manifestPath, original);
    const event = await makeEvent("recover", "2026-12-01 08-52-39");
    const liveReplayPath = path.join(directory, event.fileName);
    const archivedReplayPath = path.join(directory, "archived.dlr");
    await rename(liveReplayPath, archivedReplayPath);
    const events = [
      event,
      event,
      await makeEvent("wrong-character", "2026-12-01 08-54-49"),
      await makeEvent("ambiguous", "2026-12-01 08-56-23"),
      await makeEvent("ambiguous", "2026-12-01 08-57-36"),
      await makeEvent("conflicting-account", "2026-12-01 08-58-36"),
    ];
    await writeFile(diagnosticPath, events.map((line) => JSON.stringify(line)).join("\n"));
    const ratings = { player1: { characterMmr: 2205 } };
    const readReplayRatingsFromLog = vi.fn(
      async () =>
        new Map(
          events.map(({ fileName }) => [
            fileName.toLowerCase(),
            { ratings, player1SteamId: "123" },
          ]),
        ),
    );
    const parseReplayFile = vi.fn(async (filePath: string) => {
      const fields = decodeReplayFields(await readFile(filePath));
      return {
        contentHash: path.basename(filePath),
        player1: fields.ReplayInfo_P1Name,
        player1Character: fields.P1,
        player2: fields.ReplayInfo_P2Name,
        player2Character: fields.P2,
      };
    });
    const isBusy = vi.fn(() => true);
    const options = {
      markerPath,
      diagnosticPath,
      videoPaths: [videoPath],
      manifestPathForVideo: () => manifestPath,
      parseReplayFile,
      readReplayRatingsFromLog,
      alternateSavedPath: (candidate: string) =>
        candidate === liveReplayPath ? archivedReplayPath : null,
      isBusy,
    };
    expect(await repairRecordingReplayLinks(options)).toEqual({
      recordings: 0,
      games: 0,
      deferred: true,
    });
    await expect(stat(markerPath)).rejects.toMatchObject({ code: "ENOENT" });
    expect(await readFile(manifestPath, "utf8")).toBe(original);

    isBusy.mockReturnValue(false);
    readReplayRatingsFromLog.mockClear();
    expect(await repairRecordingReplayLinks(options)).toEqual({
      recordings: 1,
      games: 1,
      deferred: false,
    });
    const repaired = JSON.parse(await readFile(manifestPath, "utf8"));
    expect(repaired.games[0]).toMatchObject({
      matchId: "recover",
      replayPath: liveReplayPath,
      replay: { player1: name, player1SteamId: "123", ratings },
    });
    expect(repaired.games.slice(1)).toEqual(manifest.games.slice(1));
    expect(repaired.replays.map(({ matchId }: { matchId: string }) => matchId)).toEqual([
      "later",
      "recover",
    ]);
    expect(repaired).toMatchObject({
      replayPath: manifest.replayPath,
      replay: manifest.replay,
      tags: manifest.tags,
    });
    expect(readReplayRatingsFromLog).toHaveBeenCalledTimes(1);
    expect(await readFile(videoPath, "utf8")).toBe("original recording");
    expect((await stat(videoPath)).mtimeMs).toBe(before.mtimeMs);

    parseReplayFile.mockClear();
    expect(await repairRecordingReplayLinks(options)).toBeNull();
    expect(parseReplayFile).not.toHaveBeenCalled();
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
