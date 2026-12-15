const fs = require("node:fs");
const path = require("node:path");
const readline = require("node:readline");
const { randomUUID } = require("node:crypto");
const { linkRecordingReplay, replayMatchesGame } = require("./automatic-replay-association.cjs");
const { loggedReplayPathSpellings, resolveLoggedReplayPath } = require("./replay-text.cjs");

async function readIfPresent(read) {
  try {
    return await read();
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return null;
  }
}

async function loggedReplayEvents(diagnosticPath) {
  const log = await readIfPresent(() => fs.promises.open(diagnosticPath));
  const events = new Map();
  if (!log) return events;
  const matchIdsByReplayPath = new Map();
  const lines = readline.createInterface({
    input: log.createReadStream({ encoding: "utf8" }),
    crlfDelay: Infinity,
  });
  for await (const line of lines) {
    if (!line.includes('"watcher-replay-detected"')) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    if (
      entry?.event !== "watcher-replay-detected" ||
      !entry.matchId ||
      typeof entry.replayPath !== "string" ||
      !path.isAbsolute(entry.replayPath) ||
      path.extname(entry.replayPath).toLowerCase() !== ".dlr"
    ) {
      continue;
    }
    if (!events.has(entry.matchId)) events.set(entry.matchId, entry);
    else if (events.get(entry.matchId)?.replayPath !== entry.replayPath) {
      // A reused match ID with competing replay files cannot be recovered safely.
      events.set(entry.matchId, null);
    }
    const replayKey = entry.replayPath.toLowerCase();
    if (!matchIdsByReplayPath.has(replayKey)) matchIdsByReplayPath.set(replayKey, entry.matchId);
    else if (matchIdsByReplayPath.get(replayKey) !== entry.matchId) {
      matchIdsByReplayPath.set(replayKey, null);
    }
  }
  for (const [matchId, entry] of events) {
    if (
      !entry ||
      matchIdsByReplayPath.get(entry.replayPath.toLowerCase()) !== matchId ||
      loggedReplayPathSpellings(entry.replayPath).length < 2
    ) {
      events.delete(matchId);
    }
  }
  return events;
}

async function replaceManifest(manifestPath, original, manifest, isBusy) {
  const temporaryPath = `${manifestPath}.replay-repair-${randomUUID()}.tmp`;
  try {
    await fs.promises.writeFile(temporaryPath, JSON.stringify(manifest, null, 2), { flag: "wx" });
    // Check and replace in the same turn so another app operation can't interleave here.
    if (
      isBusy() ||
      !fs.lstatSync(manifestPath, { throwIfNoEntry: false })?.isFile() ||
      fs.readFileSync(manifestPath, "utf8") !== original
    ) {
      return false;
    }
    fs.renameSync(temporaryPath, manifestPath);
    return true;
  } finally {
    await readIfPresent(() => fs.promises.unlink(temporaryPath));
  }
}

async function repairRecordingReplayLinks({
  markerPath,
  diagnosticPath,
  videoPaths,
  manifestPathForVideo,
  parseReplayFile,
  readReplayRatingsFromLog,
  alternateSavedPath,
  formatCharacter,
  isBusy,
}) {
  if (await readIfPresent(() => fs.promises.stat(markerPath))) return null;
  const events = await loggedReplayEvents(diagnosticPath);
  const ratingsByLog = new Map();
  let recordings = 0;
  let games = 0;
  let deferred = false;
  for (const videoPath of events.size ? videoPaths : []) {
    const manifestPath = manifestPathForVideo(videoPath);
    if (!(await readIfPresent(() => fs.promises.lstat(manifestPath)))?.isFile()) continue;
    const original = await readIfPresent(() => fs.promises.readFile(manifestPath, "utf8"));
    if (!original) continue;
    let manifest;
    try {
      manifest = JSON.parse(original);
    } catch {
      continue;
    }
    if (
      manifest?.source !== "automatic" ||
      !manifest.stoppedAt ||
      manifest.clip ||
      !Array.isArray(manifest.games)
    ) {
      continue;
    }
    const summaryPath = manifest.replayPath;
    const replays = Array.isArray(manifest.replays) ? manifest.replays : [];
    let updatedGames = 0;
    for (const game of manifest.games) {
      const event = events.get(game?.matchId);
      if (!event) continue;
      const links = replays.filter((link) => link?.matchId === game.matchId);
      if (links.length > 1) continue;
      const [link] = links;
      const currentPath = game.replayPath || link?.replayPath;
      let replayPath;
      try {
        replayPath = await resolveLoggedReplayPath(event.replayPath, alternateSavedPath);
      } catch (error) {
        if (error.code === "AMBIGUOUS_REPLAY_PATH") continue;
        throw error;
      }
      if (
        [game.replayPath, link?.replayPath].some(
          (stored) => stored && stored !== replayPath && stored !== event.replayPath,
        )
      ) {
        continue;
      }
      let replay = await readIfPresent(() => parseReplayFile(replayPath));
      if (!replay) {
        const alternate = alternateSavedPath?.(replayPath);
        if (alternate) replay = await readIfPresent(() => parseReplayFile(alternate));
      }
      if (!replayMatchesGame(game, replay, formatCharacter)) continue;
      const previous = game.replay ?? link?.replay;
      if (
        [game.replay, link?.replay].some(
          (stored) => stored?.contentHash && stored.contentHash !== replay.contentHash,
        )
      ) {
        continue;
      }
      if (
        currentPath === replayPath &&
        previous?.player1 === replay.player1 &&
        previous?.player2 === replay.player2
      ) {
        continue;
      }
      let details;
      if (typeof event.logPath === "string" && path.isAbsolute(event.logPath)) {
        if (!ratingsByLog.has(event.logPath)) {
          ratingsByLog.set(
            event.logPath,
            await readIfPresent(() => readReplayRatingsFromLog(event.logPath)),
          );
        }
        details = ratingsByLog.get(event.logPath)?.get(path.basename(replayPath).toLowerCase());
      }
      const steamKeys = ["player1SteamId", "player2SteamId"];
      if (
        steamKeys.some(
          (key) => details?.[key] && game.metadata?.[key] && details[key] !== game.metadata[key],
        )
      ) {
        continue;
      }
      linkRecordingReplay(
        manifest,
        game.matchId,
        replayPath,
        {
          ...previous,
          ...replay,
          ratings: details?.ratings ?? previous?.ratings ?? replay.ratings,
          player1SteamId:
            details?.player1SteamId || previous?.player1SteamId || game.metadata?.player1SteamId,
          player2SteamId:
            details?.player2SteamId || previous?.player2SteamId || game.metadata?.player2SteamId,
        },
        {
          updateSummary:
            !summaryPath || summaryPath === currentPath || summaryPath === event.replayPath,
        },
      );
      updatedGames += 1;
    }
    if (!updatedGames) continue;
    if (await replaceManifest(manifestPath, original, manifest, () => isBusy(videoPath))) {
      recordings += 1;
      games += updatedGames;
    } else {
      deferred = true;
    }
  }
  if (!deferred) await fs.promises.writeFile(markerPath, "", { flag: "a" });
  return { recordings, games, deferred };
}

module.exports = { repairRecordingReplayLinks };
