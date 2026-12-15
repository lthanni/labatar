const { stat } = require("node:fs/promises");

const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const windows1252 = new TextDecoder("windows-1252");

function decodeUtf8(latin1Text) {
  try {
    return utf8.decode(Buffer.from(latin1Text, "latin1"));
  } catch {
    return null;
  }
}

function loggedReplayPathSpellings(latin1Path) {
  if (!/[\u0080-\u00ff]/.test(latin1Path)) return [latin1Path];
  // Logs preserve the original UTF-8 bytes. Some game builds use the Windows
  // code page when turning those same bytes into a filename.
  return [
    ...new Set(
      [
        latin1Path,
        decodeUtf8(latin1Path),
        windows1252.decode(Buffer.from(latin1Path, "latin1")),
      ].filter(Boolean),
    ),
  ];
}

async function resolveLoggedReplayPath(latin1Path, alternateSavedPath) {
  const [exact, ...alternatives] = loggedReplayPathSpellings(latin1Path);
  if (!alternatives.length) return exact;

  // Only try other spellings when the original path is missing.
  const isFile = async (candidate) => {
    try {
      return (await stat(candidate)).isFile();
    } catch (error) {
      if (error.code === "ENOENT") return false;
      throw error;
    }
  };
  const exists = async (candidate) => {
    if (await isFile(candidate)) return true;
    const alternate = alternateSavedPath?.(candidate);
    return alternate ? isFile(alternate) : false;
  };
  if (await exists(exact)) return exact;
  const matches = (await Promise.all(alternatives.map(exists)))
    .map((exists, index) => (exists ? alternatives[index] : null))
    .filter(Boolean);
  if (matches.length > 1) {
    const error = new Error("The replay filename matches multiple files.");
    error.code = "AMBIGUOUS_REPLAY_PATH";
    throw error;
  }
  return matches[0] ?? exact;
}

function decodeReplayFields(contentBuffer) {
  const content = contentBuffer.toString("latin1");
  const fields = {};
  for (const match of content.match(/[ -~]{3,}/g) ?? []) {
    const separator = match.indexOf(" = ");
    if (separator > 0) fields[match.slice(0, separator)] = match.slice(separator + 3);
  }
  // Names are UTF-8 lines inside the otherwise binary replay. The printable
  // ASCII scan stops at the first byte of a multibyte character.
  for (const [, key, value] of content.matchAll(/^(ReplayInfo_P[12]Name) = ([^\r\n\0]*)/gm)) {
    const name = decodeUtf8(value);
    if (name !== null) fields[key] = name;
  }
  return fields;
}

module.exports = { loggedReplayPathSpellings, resolveLoggedReplayPath, decodeReplayFields };
