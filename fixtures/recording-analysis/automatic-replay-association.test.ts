import { createRequire } from "node:module";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vite-plus/test";

const require = createRequire(import.meta.url);
const { MatchLogWatcher } = require("../../electron/match-watcher.cjs");
const { decodeReplayFields, resolveLoggedReplayPath } = require("../../electron/replay-text.cjs");
const {
  takePendingReplayMatch,
  replayMatchesGame,
  replayRoundScore,
} = require("../../electron/automatic-replay-association.cjs");

describe("automatic replay association", () => {
  it("resolves a UTF-8 log path to the filename written with the Windows code page", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "labatar-replay-path-"));
    const fileBytes = Buffer.from("2026-12-01 08-52-39 $𝑻𝒊𝑳𝑳.dlr");
    const loggedPath = path.join(directory, fileBytes.toString("latin1"));
    const windowsPath = path.join(directory, new TextDecoder("windows-1252").decode(fileBytes));
    const unicodePath = path.join(directory, fileBytes.toString("utf8"));
    try {
      await fs.writeFile(windowsPath, "");
      expect(await resolveLoggedReplayPath(loggedPath)).toBe(windowsPath);
      await fs.writeFile(unicodePath, "");
      await expect(resolveLoggedReplayPath(loggedPath)).rejects.toThrow("multiple files");
      await fs.writeFile(loggedPath, "");
      expect(await resolveLoggedReplayPath(loggedPath)).toBe(loggedPath);
    } finally {
      await fs.rm(directory, { recursive: true, force: true });
    }
  });

  it("preserves complete UTF-8 player names and the ASCII replay fields", () => {
    const replay = Buffer.from(
      "\0\nReplayInfo_P1Name = {%sp:PlatformIcon:%c:Steam}\\_@@$𝑻𝒊𝑳𝑳\n" +
        "ReplayInfo_P2Name = 蘇卡\nP1 = Ozai\nP2 = Aang\nTM_WinsT1 = 2\n",
    );
    expect(decodeReplayFields(replay)).toEqual({
      ReplayInfo_P1Name: "{%sp:PlatformIcon:%c:Steam}\\_@@$𝑻𝒊𝑳𝑳",
      ReplayInfo_P2Name: "蘇卡",
      P1: "Ozai",
      P2: "Aang",
      TM_WinsT1: "2",
    });
  });

  it("publishes watcher state only when its contents change", () => {
    const states: string[] = [];
    const watcher = new MatchLogWatcher({
      onState: (state: unknown) => states.push(JSON.stringify(state)),
    });
    watcher.emit();
    watcher.emit();
    expect(states).toHaveLength(1);

    watcher.currentMatch = { matchId: "live", player1: { character: "Aang" } };
    watcher.emit();
    watcher.currentMatch.player1.character = "Korra";
    watcher.emit();
    watcher.emit();
    expect(states).toHaveLength(3);
  });

  it("matches a replay to the ended match even when an older game has no replay", async () => {
    const pending: Array<{ match: { matchId: string } }> = [];
    const attached: Array<{
      replayPath: string;
      matchId: string | null;
      pendingMatchId: string | null;
    }> = [];
    const watcher = new MatchLogWatcher({
      onMatchEnded: (match: { matchId: string }) => pending.push({ match }),
      onReplaySaved: (replayPath: string, matchId: string | null) => {
        const match = takePendingReplayMatch(pending, matchId);
        attached.push({ replayPath, matchId, pendingMatchId: match?.match.matchId ?? null });
      },
    });

    watcher.currentMatch = { matchId: "gg8", lobbyId: "old-lobby" };
    await watcher.processLine("[00:44:40] EndMatch: Match ended and telemetry submitted");
    await watcher.processLine("[00:45:11] SetNewMatch: New match started with ID bustafat");
    await watcher.processLine("[00:47:41] EndMatch: Match ended and telemetry submitted");
    await watcher.processLine("[00:47:41] Successfully wrote replay file: C:/replays/bustafat.dlr");

    expect(attached).toEqual([
      {
        replayPath: "C:/replays/bustafat.dlr",
        matchId: "bustafat",
        pendingMatchId: "bustafat",
      },
    ]);
    expect(pending.map((entry) => entry.match.matchId)).toEqual(["gg8"]);
  });

  it("leaves a replay unlinked when the log provides no match identity", async () => {
    const pending = [{ match: { matchId: "old" } }];
    let linkedMatchId: string | null = "unexpected";
    const watcher = new MatchLogWatcher({
      onReplaySaved: (_replayPath: string, matchId: string | null) => {
        linkedMatchId = takePendingReplayMatch(pending, matchId)?.match.matchId ?? null;
      },
    });

    await watcher.processLine("[00:47:41] Successfully wrote replay file: C:/replays/unknown.dlr");

    expect(linkedMatchId).toBeNull();
    expect(pending).toHaveLength(1);
  });

  it("links a delayed replay after the rematch starts", async () => {
    const pending: Array<{ match: { matchId: string } }> = [];
    const linked: Array<string | undefined> = [];
    const watcher = new MatchLogWatcher({
      onMatchEnded: (match: { matchId: string }) => pending.push({ match }),
      onReplaySaved: (_replayPath: string, matchId: string | null) => {
        linked.push(takePendingReplayMatch(pending, matchId)?.match.matchId);
      },
    });

    await watcher.processLine("[08:07:05] SetNewMatch: New match started with ID first-game");
    await watcher.processLine("[08:08:32] EndMatch: Match ended and telemetry submitted");
    await watcher.processLine("[08:08:34] SetNewMatch: New match started with ID second-game");
    await watcher.processLine(
      "[08:08:37] Successfully wrote replay file: C:\\replays\\2026-11-14 08-08-32 Player 1 Vs Player 2.dlr",
    );

    expect(linked).toEqual(["first-game"]);
    expect(pending).toHaveLength(0);
    expect(watcher.currentMatch.matchId).toBe("second-game");
  });

  it("links out-of-order saves by filename time across midnight", async () => {
    const linked: Array<string | null> = [];
    const watcher = new MatchLogWatcher({
      onReplaySaved: (_replayPath: string, matchId: string | null) => linked.push(matchId),
    });

    for (const line of [
      "[23:59:00] SetNewMatch: New match started with ID first-game",
      "[23:59:59] EndMatch: Match ended and telemetry submitted",
      "[00:00:02] SetNewMatch: New match started with ID second-game",
      "[00:01:01] EndMatch: Match ended and telemetry submitted",
      "[00:01:02] Successfully wrote replay file: C:/replays/2026-11-15 00-01-02 Player 1 Vs Player 2.dlr",
      "[00:01:03] Successfully wrote replay file: C:/replays/2026-11-15 00-00-00 Player 1 Vs Player 2.dlr",
    ]) {
      await watcher.processLine(line);
    }

    expect(linked).toEqual(["second-game", "first-game"]);
  });

  it("leaves ambiguous and stale timestamped saves unlinked", async () => {
    const linked: Array<string | null> = [];
    const watcher = new MatchLogWatcher({
      onReplaySaved: (_replayPath: string, matchId: string | null) => linked.push(matchId),
    });

    for (const line of [
      "[08:07:05] SetNewMatch: New match started with ID first-game",
      "[08:08:32] EndMatch: Match ended and telemetry submitted",
      "[08:08:33] SetNewMatch: New match started with ID second-game",
      "[08:08:33] EndMatch: Match ended and telemetry submitted",
      "[08:08:34] Successfully wrote replay file: C:/replays/2026-11-14 08-08-33 Player 1 Vs Player 2.dlr",
      "[08:10:32] Successfully wrote replay file: C:/replays/2026-11-14 08-08-32 Player 1 Vs Player 2.dlr",
    ]) {
      await watcher.processLine(line);
    }

    expect(linked).toEqual([null, null]);
  });

  it("rejects a replay with another game's characters, including during a name rebuild", () => {
    const game = { metadata: { player1Character: "Aang", player2Character: "Korra" } };
    expect(replayMatchesGame(game, { player1Character: "Aang", player2Character: "Kyoshi" })).toBe(
      false,
    );
    expect(replayMatchesGame(game, { player1Character: "Aang", player2Character: "Korra" })).toBe(
      true,
    );
    expect(
      replayMatchesGame({ metadata: {} }, { player1Character: "Aang", player2Character: "Korra" }),
    ).toBe(false);
    expect(
      replayMatchesGame(
        { metadata: { player1Character: "korra_nightmare", player2Character: "Aang" } },
        { player1Character: "Nightmare Korra", player2Character: "Aang" },
        (character: string) => (character === "korra_nightmare" ? "Nightmare Korra" : character),
      ),
    ).toBe(true);
  });

  it("treats an omitted score side as zero only when the other side is present", () => {
    expect(replayRoundScore({ TM_WinsT1: "4" })).toBe("4 - 0");
    expect(replayRoundScore({ TM_WinsT2: "2" })).toBe("0 - 2");
    expect(replayRoundScore({ TM_WinsT1: "1", TM_WinsT2: "1" })).toBe("1 - 1");
    expect(replayRoundScore({})).toBe("Unknown");
    expect(replayRoundScore({ TM_WinsT1: "bad" })).toBe("Unknown");
  });

  it("does not recover a match from a stale log", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "labatar-watch-"));
    const logPath = path.join(directory, "abare_log_test.txt");
    try {
      await fs.writeFile(
        logPath,
        "[00:00:00] SetNewMatch: New match started with ID stale-match\n",
      );
      const oldTime = new Date(Date.now() - 10 * 60_000);
      await fs.utimes(logPath, oldTime, oldTime);
      let recovered = false;
      const watcher = new MatchLogWatcher({
        onMatchStarted: () => {
          recovered = true;
        },
      });
      await watcher.switchToLog(logPath);
      expect(watcher.currentMatch).toBeNull();
      expect(recovered).toBe(false);
      expect(watcher.offset).toBe((await fs.stat(logPath)).size);
    } finally {
      await fs.unlink(logPath);
      await fs.rmdir(directory);
    }
  });

  it("does not recover a match that ended by quit in a fresh log", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "labatar-watch-"));
    const logPath = path.join(directory, "abare_log_test.txt");
    try {
      await fs.writeFile(
        logPath,
        [
          "[00:00:00] SetNewMatch: New match started with ID ended-match",
          "[00:00:30] Ending Netplay from script with reason: Quit",
          "",
        ].join("\n"),
      );
      const watcher = new MatchLogWatcher({});
      await watcher.switchToLog(logPath);
      expect(watcher.currentMatch).toBeNull();
    } finally {
      await fs.unlink(logPath);
      await fs.rmdir(directory);
    }
  });
});
