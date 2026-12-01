import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  Paper,
  Stack,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import supportMap from "../electron/support-map.json";
import { CharacterTabActions } from "./CharacterTabActions";
import { ComboRouteText } from "./ComboRouteText";
import {
  ComboCharacterCompatibilityFields,
  ComboCharacterPortraits,
  ComboCompatibilityEditor,
  type ComboCompatibilityEdit,
} from "./ComboCharacterCompatibility";
import {
  applyComboCharacterAssignments,
  isComboCharacterCompatibility,
} from "./combo-character-compatibility";
import type { GetScopePortrait } from "./ScopePortrait";
import { characterTechOpenComboEvent } from "./character-tech";
import { ComboInputInspector } from "./ComboInputInspector";
import { ControllerBindingsDialog, type ControllerBindings } from "./ControllerBindingsDialog";
import { ComboRecordButton } from "./ComboRecordButton";
import { VideoPicker } from "./VideoPicker";
import {
  comboScreenPositions,
  comboScreenPositionOrEmpty,
  isComboScreenPosition,
} from "./combo-screen-position";
import { ComboCandidateReview } from "./ComboCandidateReview";
import {
  candidateComboFromItem,
  candidateMatchesPublishedCombo,
  candidateReviewStatus,
  countCandidates,
  isActiveCandidate,
  finishUploadedCandidate,
  mergeCandidateItems,
  candidatePublicationMatches,
  savedCandidateRecording,
  type ComboCandidate,
} from "./combo-candidates";
import {
  comboStarter,
  comboStarterFromRoute,
  comboStarterGroup,
  comboStarterGroups,
} from "./combo-starter";
import { routeAuditTargets } from "./combo-route-audit";
import { candidateRecordingTitle, formatComboRecordingBaseName } from "./combo-recording-name";
import {
  comboClipExportedEvent,
  comboClipTrimmedEvent,
  comboRecordingRenamedEvent,
} from "./combo-input-route";
import { useObsRecording } from "./ObsRecordingContext";
import {
  comboRouteFormatError,
  comboNoteCategoryLabel,
  comboNoteRangeOffsets,
  formatComboRoute,
  normalizeComboNoteRanges,
  normalizeComboNotes,
} from "./combo-notes";
import {
  catalogSnapshot,
  comboItems,
  comboStarterOptions,
  comboStatuses,
  countLocalCombos,
  deleteSavedCatalogCombo,
  effectiveDifficulty,
  emptyComboWorkspace,
  emptyPersonalEntry,
  localRevisionDraft,
  replaceLocalComboWithCatalog,
  numericDamage,
  readComboWorkspace,
  replaceComboEntries,
  slugComboText,
  writeComboWorkspace,
  type ComboItem,
  type ComboRecordingLink,
  type ComboRole,
  type ComboStatus,
  type ComboWorkspaceData,
  type ConfirmFact,
  type LocalCombo,
  type PersonalComboEntry,
} from "./combo-gameplan";
import {
  fetchPublishedCatalog,
  readPublishedCatalogCache,
  writePublishedCatalogCache,
  type PublishedCatalog,
} from "./published-catalog";
import { publishedComboFromDraft, type PublishComboDraft } from "./publish-combo-draft";
import {
  comboHasNoInputRecording,
  comboMediaGap,
  comboYouTubeVideo,
  isLocalMp4,
  type ComboMediaGap,
} from "./combo-media";
import type { RecordedVideo } from "./recording-types";
import type { WebArtworkLibrary } from "./web/artwork";
import {
  forgetPendingYouTubeUpload,
  pendingYouTubeUploadUrl,
  pendingYouTubeUploadsChangedEvent,
  savePendingYouTubeUpload,
} from "./youtube-pending-uploads";
import { YouTubeRecordingPlayer, youtubeVideoId } from "./YouTubeRecordingPlayer";

const RecordingViewer = lazy(async () => ({
  default: (await import("./RecordingViewer")).RecordingViewer,
}));

const names: Record<string, string> = {
  "avatar-aang": "Avatar Aang",
  "nightmare-korra": "Nightmare Korra",
  "dark-avatar-unalaq": "Dark Avatar Unalaq",
  "firelord-sozin": "Firelord Sozin",
  "lo-and-li": "Lo and Li",
  "ming-hua": "Ming-Hua",
  "p-li": "P'Li",
};
const roster = Object.keys(supportMap);
const displayName = (id: string) =>
  names[id] ??
  id
    .split("-")
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ""))
    .join(" ");
const comboDisplayName = (item: ComboItem, personal: PersonalComboEntry) =>
  personal.name.trim() || item.name.trim();
const catalogId = (name: string) => slugComboText(name);
const loadUpstreamCandidatesKey = "labatar-load-upstream-candidates";
const candidateSignInDismissedKey = "labatar-candidate-sign-in-dismissed";
const pendingPageComboRecordingKey = "labatar-pending-page-combo-recording-v1";
const pendingComboLabRecordingKey = "labatar-pending-combo-lab-recording-v1";
const selectedComboStorageKey = "labatar-selected-combo-v1";

function readSelectedCombo(): { id: string; tab: "gameplan" | "raw" } | null {
  try {
    const value = JSON.parse(localStorage.getItem(selectedComboStorageKey) ?? "null");
    return value &&
      typeof value.id === "string" &&
      value.id.length > 0 &&
      (value.tab === "gameplan" || value.tab === "raw")
      ? value
      : null;
  } catch {
    return null;
  }
}

type PendingPageComboRecording = { comboId: string; sessionId: string };

function readPendingComboLabRecording(): PendingPageComboRecording | null {
  try {
    const value = JSON.parse(localStorage.getItem(pendingComboLabRecordingKey) ?? "null");
    return value && typeof value.comboId === "string" && typeof value.sessionId === "string"
      ? value
      : null;
  } catch {
    return null;
  }
}

function readPendingPageComboRecording(): PendingPageComboRecording | null {
  try {
    const value = JSON.parse(localStorage.getItem(pendingPageComboRecordingKey) ?? "null");
    return value && typeof value.comboId === "string" && typeof value.sessionId === "string"
      ? value
      : null;
  } catch {
    return null;
  }
}

type RawFilters = {
  search: string;
  source: string;
  character: string;
  support: string;
  starter: string;
  position: string;
  status: string;
  hitconfirm: string;
  counterhit: string;
  media: string;
  minDamage: string;
  maxPips: string;
  maxFlow: string;
  maxDifficulty: string;
};
const emptyRaw = (): RawFilters => ({
  search: "",
  source: "all",
  character: "all",
  support: "all",
  starter: "all",
  position: "all",
  status: "all",
  hitconfirm: "all",
  counterhit: "all",
  media: "all",
  minDamage: "",
  maxPips: "",
  maxFlow: "",
  maxDifficulty: "",
});
function activeRawFilters(raw: RawFilters): [keyof RawFilters, string][] {
  const labels: [keyof RawFilters, string][] = [
    ["search", `Search: ${raw.search.trim()}`],
    ["source", `Source: ${raw.source}`],
    ["character", `Character: ${displayName(raw.character)}`],
    ["support", `Support: ${displayName(raw.support)}`],
    ["starter", `Starter: ${raw.starter}`],
    ["position", `Position: ${raw.position}`],
    ["status", `Status: ${raw.status || "Blank"}`],
    ["hitconfirm", `Hitconfirm: ${raw.hitconfirm}`],
    ["counterhit", `Counterhit: ${raw.counterhit}`],
    ["media", `Media: ${raw.media}`],
    ["minDamage", `Damage ≥ ${raw.minDamage}`],
    ["maxPips", `Pips ≤ ${raw.maxPips}`],
    ["maxFlow", `Flow ≤ ${raw.maxFlow}`],
    ["maxDifficulty", `Difficulty ≤ ${raw.maxDifficulty}`],
  ];
  const defaults = emptyRaw();
  return labels.filter(
    ([key]) => raw[key] !== defaults[key] && (key !== "search" || raw.search.trim()),
  );
}
const rawColumns = [
  ["source", "Source"],
  ["character", "Character"],
  ["support", "Support"],
  ["starter", "Starter"],
  ["name", "Name"],
  ["position", "Position"],
  ["damage", "Damage"],
  ["difficulty", "Difficulty"],
  ["pips", "Pips"],
  ["flow", "Flow"],
  ["counterhit", "Counterhit"],
  ["hitconfirm", "Hitconfirm"],
  ["status", "Status"],
  ["media", "Media"],
  ["route", "Route"],
  ["tags", "Tags"],
] as const;
type RawColumn = (typeof rawColumns)[number][0];
const browserRawColumns = rawColumns.filter(
  ([id]) => id !== "source" && id !== "status" && id !== "tags",
);

function field(
  item: ComboItem,
  entry: PersonalComboEntry,
  column: RawColumn,
  gap: ComboMediaGap,
  tags: readonly string[] = entry.tags,
): string | number | null {
  switch (column) {
    case "source":
      return item.local?.originCatalog
        ? "Local revision"
        : item.candidate
          ? `Candidate · ${candidateReviewStatus(item.candidate)}`
          : item.source;
    case "character":
      return displayName(item.characterId);
    case "support":
      return displayName(item.supportId);
    case "starter":
      return item.starter;
    case "name":
      return entry.name || item.name;
    case "position":
      return item.screenPosition || "—";
    case "damage":
      return numericDamage(item.damage);
    case "difficulty":
      return effectiveDifficulty(item, entry);
    case "pips":
      return item.pips;
    case "flow":
      return item.flow;
    case "counterhit":
      return item.counterhit === "yes" ? "Required" : item.counterhit === "no" ? "No" : "—";
    case "hitconfirm":
      return item.hitconfirm === "unknown" ? "—" : item.hitconfirm;
    case "status":
      return entry.status;
    case "media":
      return gap ?? "Video available";
    case "route":
      return item.route;
    case "tags":
      return tags.join(", ");
  }
}

function matchesRaw(
  item: ComboItem,
  entry: PersonalComboEntry,
  filters: RawFilters,
  gap: ComboMediaGap,
  tags: readonly string[] = entry.tags,
): boolean {
  const search = filters.search.trim().toLowerCase();
  if (
    search &&
    ![item.name, entry.name, item.route, item.starter, item.screenPosition, ...tags].some((value) =>
      value.toLowerCase().includes(search),
    )
  )
    return false;
  if (
    filters.source !== "all" &&
    (filters.source === "Candidate" ? !item.candidate : item.source !== filters.source)
  )
    return false;
  if (filters.character !== "all" && item.characterId !== filters.character) return false;
  if (filters.support !== "all" && item.supportId !== filters.support) return false;
  if (filters.starter !== "all" && item.starter !== filters.starter) return false;
  if (filters.position !== "all" && item.screenPosition.toLowerCase() !== filters.position)
    return false;
  if (filters.status !== "all" && entry.status !== filters.status) return false;
  if (filters.hitconfirm !== "all" && item.hitconfirm !== filters.hitconfirm) return false;
  if (filters.counterhit !== "all" && item.counterhit !== filters.counterhit) return false;
  if (filters.media !== "all" && gap !== filters.media) return false;
  if (filters.minDamage && (numericDamage(item.damage) ?? -1) < Number(filters.minDamage))
    return false;
  if (filters.maxPips && item.pips > Number(filters.maxPips)) return false;
  if (filters.maxFlow && item.flow > Number(filters.maxFlow)) return false;
  if (
    filters.maxDifficulty &&
    (effectiveDifficulty(item, entry) ?? 6) > Number(filters.maxDifficulty)
  )
    return false;
  return true;
}

function SelectField({
  label,
  value,
  options,
  onChange,
  width = 150,
  error = false,
  helperText,
}: {
  label: string;
  value: string;
  options: Array<[string, string]>;
  onChange: (value: string) => void;
  width?: number;
  error?: boolean;
  helperText?: string;
}) {
  return (
    <TextField
      select
      size="small"
      label={label}
      value={value}
      error={error}
      helperText={helperText}
      onChange={(event) => onChange(event.target.value)}
      sx={{ minWidth: width }}
      slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
    >
      {options.map(([key, text]) => (
        <option key={key} value={key}>
          {text}
        </option>
      ))}
    </TextField>
  );
}

export function ComboSourceCounts({ local, candidates }: { local: number; candidates: number }) {
  if (local === 0 && candidates === 0) return null;
  return (
    <Stack direction="row" spacing={0.75} sx={{ justifyContent: "center", mt: 0.5 }}>
      {local > 0 && (
        <Typography
          variant="caption"
          aria-label={`${local} local ${local === 1 ? "combo" : "combos"}`}
          title={`${local} local ${local === 1 ? "combo" : "combos"}`}
          sx={{ color: "info.main", fontWeight: 700, lineHeight: 1 }}
        >
          ({local})
        </Typography>
      )}
      {candidates > 0 && (
        <Typography
          variant="caption"
          aria-label={`${candidates} ${candidates === 1 ? "candidate" : "candidates"}`}
          title={`${candidates} ${candidates === 1 ? "candidate" : "candidates"}`}
          sx={{ color: "secondary.main", fontWeight: 700, lineHeight: 1 }}
        >
          ({candidates})
        </Typography>
      )}
    </Stack>
  );
}

function ComboPipIcons({ pips }: { pips: number }) {
  const [available, setAvailable] = useState(Boolean(window.electronAPI?.artwork));
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const refresh = () => {
      setAvailable(Boolean(window.electronAPI?.artwork));
      setVersion((current) => current + 1);
    };
    window.addEventListener("labatar-artwork-imported", refresh);
    return () => window.removeEventListener("labatar-artwork-imported", refresh);
  }, []);

  const count = Number.isFinite(pips) ? Math.min(7, Math.max(0, Math.trunc(pips))) : 0;
  if (count === 0) return null;
  if (!available) return <Typography variant="caption">{pips} pips</Typography>;

  return (
    <Box
      role="img"
      aria-label={`${pips} ${pips === 1 ? "pip" : "pips"}`}
      title={`${pips} ${pips === 1 ? "pip" : "pips"}`}
      sx={{ display: "flex", flexShrink: 0, alignItems: "center", gap: 0.25 }}
    >
      {Array.from({ length: count }, (_, index) => 8 - count + index).map((dot) => (
        <Box
          key={dot}
          component="img"
          src={`labatar-media://artwork/${dot === 1 ? "pips" : `chakradot_${dot}`}.png?v=${version}`}
          alt=""
          onError={() => setAvailable(false)}
          sx={{ width: 16, height: 16, objectFit: "contain", display: "block" }}
        />
      ))}
    </Box>
  );
}

function ComboFlowMeter({ flow }: { flow: number }) {
  const [available, setAvailable] = useState(Boolean(window.electronAPI?.artwork));
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const refresh = () => {
      setAvailable(Boolean(window.electronAPI?.artwork));
      setVersion((current) => current + 1);
    };
    window.addEventListener("labatar-artwork-imported", refresh);
    return () => window.removeEventListener("labatar-artwork-imported", refresh);
  }, []);

  if (!available) return <Chip size="small" label={`${flow} flow`} variant="outlined" />;
  const amount = Number.isFinite(flow) ? Math.max(0, flow) : 0;
  const fill = Math.min(amount / 500, 1);

  return (
    <Box
      role="meter"
      aria-label="Flow cost"
      aria-valuemin={0}
      aria-valuemax={500}
      aria-valuenow={Math.min(amount, 500)}
      aria-valuetext={`${flow} flow`}
      title={`${flow} flow`}
      sx={{ width: 120, height: 18, position: "relative", flexShrink: 0 }}
    >
      <Box
        component="img"
        src={`labatar-media://artwork/chi_frame_bg.png?v=${version}`}
        alt=""
        onError={() => setAvailable(false)}
        sx={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
      />
      <Box
        sx={{
          position: "absolute",
          left: "2.5%",
          top: "27%",
          width: `${fill * 95}%`,
          height: "48%",
          bgcolor: "#38d4e7",
          backgroundImage: "linear-gradient(110deg, #22c6db, #8beaf2)",
          clipPath: "polygon(0 0, 98% 0, 100% 100%, 2% 100%)",
        }}
      />
      <Box
        component="img"
        src={`labatar-media://artwork/chi_frame.png?v=${version}`}
        alt=""
        onError={() => setAvailable(false)}
        sx={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
      />
      <Typography
        component="span"
        aria-hidden="true"
        sx={{
          position: "absolute",
          right: 7,
          top: -1,
          color: "#fff",
          fontSize: 13,
          fontWeight: 900,
          fontVariantNumeric: "tabular-nums",
          lineHeight: "18px",
          WebkitTextStroke: "0.5px #1c2a30",
          textShadow: "1px 1px 0 #1c2a30, -1px -1px 0 #1c2a30",
        }}
      >
        {flow}
      </Typography>
    </Box>
  );
}

export function PortraitPicker({
  open,
  kind,
  options,
  character,
  webArtwork,
  localCount,
  candidateCount,
  onClose,
  onChoose,
}: {
  open: boolean;
  kind: "character" | "support";
  options: string[];
  character: string;
  webArtwork?: WebArtworkLibrary | null;
  localCount: (id: string) => number;
  candidateCount?: (id: string) => number;
  onClose: () => void;
  onChoose: (id: string) => void;
}) {
  const [images, setImages] = useState<Record<string, string | null>>({});
  const pairs = options.map((id) => ({
    character: kind === "character" ? displayName(id) : displayName(character),
    support:
      kind === "support"
        ? displayName(id)
        : (Object.values(supportMap[displayName(id) as keyof typeof supportMap] ?? {})[0] ?? ""),
  }));
  const webImages = webArtwork
    ? Object.fromEntries(
        options.map((id, index) => {
          const portrait = webArtwork.portraitArtwork(pairs[index].character, pairs[index].support);
          return [id, kind === "character" ? portrait.portraitUrl : portrait.supportUrl];
        }),
      )
    : null;
  useEffect(() => {
    if (!open || webArtwork || !window.electronAPI?.replays?.resolvePortraits) return;
    let cancelled = false;
    void window.electronAPI.replays
      .resolvePortraits({ pairs })
      .then((results) => {
        if (cancelled) return;
        setImages(
          Object.fromEntries(
            options.map((id, index) => [
              id,
              kind === "character"
                ? (results[index]?.portraitUrl ?? null)
                : (results[index]?.supportUrl ?? null),
            ]),
          ),
        );
      })
      .catch(() => {
        if (!cancelled) setImages({});
      });
    return () => {
      cancelled = true;
    };
  }, [open, kind, options.join("|"), character, webArtwork]);
  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ color: "text.primary" }}>Choose {kind}</DialogTitle>
      <DialogContent dividers>
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(125px, 1fr))",
            gap: 1,
          }}
        >
          {options.map((id) => (
            <Button
              key={id}
              variant="outlined"
              onClick={() => onChoose(id)}
              sx={{
                minHeight: 105,
                display: "flex",
                flexDirection: "column",
                gap: 0.5,
                textTransform: "none",
              }}
            >
              {(webImages ?? images)[id] ? (
                <Box
                  component="img"
                  src={(webImages ?? images)[id] ?? ""}
                  alt=""
                  sx={{ width: 55, height: 62, objectFit: "contain" }}
                />
              ) : (
                <Box
                  sx={{
                    width: 55,
                    height: 62,
                    borderRadius: 1,
                    bgcolor: "action.hover",
                    display: "grid",
                    placeItems: "center",
                  }}
                >
                  {displayName(id).slice(0, 2).toUpperCase()}
                </Box>
              )}
              <Typography variant="caption" sx={{ textAlign: "center", lineHeight: 1.2 }}>
                {displayName(id)}
              </Typography>
              <ComboSourceCounts local={localCount(id)} candidates={candidateCount?.(id) ?? 0} />
            </Button>
          ))}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}

const blankLocal = (characterId: string, supportId: string, starter: string): LocalCombo => ({
  id: "",
  characterId,
  supportId,
  starter,
  name: "",
  route: starter,
  screenPosition: "corner",
  damage: "",
  pips: 0,
  flow: 0,
  difficulty: null,
  hitconfirm: "unknown",
  counterhit: false,
  youtubeUrl: "",
});

function lacksSubmissionDetails(item: Pick<ComboItem, "damage" | "screenPosition">): boolean {
  return !item.damage.trim() || !isComboScreenPosition(item.screenPosition);
}

function submissionRouteError(route: string): string | null {
  return route.length > 2000
    ? "Use at most 2,000 characters for the route."
    : comboRouteFormatError(route);
}

function submissionDamageError(damage: string): string | null {
  if (!damage.trim()) return "Enter damage before submitting or publishing.";
  return damage.trim().length > 100 ? "Use at most 100 characters for damage." : null;
}

function LocalComboDialog({
  draft,
  personal,
  highlightSubmissionFields,
  onChooseSubmissionRecording,
  onClose,
  onSave,
}: {
  draft: LocalCombo | null;
  personal: PersonalComboEntry;
  highlightSubmissionFields: boolean;
  onChooseSubmissionRecording?: () => void;
  onClose: () => void;
  onSave: (combo: LocalCombo, personal: PersonalComboEntry) => void;
}) {
  const [form, setForm] = useState<LocalCombo | null>(null);
  const [personalForm, setPersonalForm] = useState<PersonalComboEntry>(personal);
  const [formError, setFormError] = useState("");
  useEffect(() => {
    setForm(
      draft ? { ...draft, screenPosition: comboScreenPositionOrEmpty(draft.screenPosition) } : null,
    );
    setPersonalForm({ ...personal, difficulty: personal.difficulty ?? draft?.difficulty ?? null });
    setFormError("");
  }, [draft]);
  if (!draft || !form) return <Dialog open={false} onClose={onClose} />;
  const positionInvalid = highlightSubmissionFields && !isComboScreenPosition(form.screenPosition);
  const damageError = highlightSubmissionFields ? submissionDamageError(form.damage) : null;
  const routeError = highlightSubmissionFields ? submissionRouteError(form.route) : null;
  const update = <K extends keyof LocalCombo>(key: K, value: LocalCombo[K]) =>
    setForm((old) => (old ? { ...old, [key]: value } : old));
  const save = (event: FormEvent) => {
    event.preventDefault();
    const route = formatComboRoute(form.route);
    const pendingRoute = form.recordingDraft === true && !route;
    const saveRouteError = highlightSubmissionFields
      ? submissionRouteError(route)
      : pendingRoute
        ? null
        : comboRouteFormatError(route);
    if (saveRouteError) {
      setFormError(saveRouteError);
      return;
    }
    if (positionInvalid || damageError) {
      setFormError("Complete the highlighted fields before submitting or publishing.");
      return;
    }
    const starter = comboStarter(
      route,
      form.starterOverride,
      form.publishedBase?.starterIsNonAttackStance ?? false,
    );
    if (!form.characterId.trim() || !form.supportId.trim() || (!starter && !pendingRoute)) return;
    if (!slugComboText(form.characterId) || !slugComboText(form.supportId)) {
      setFormError("Choose valid character and support IDs.");
      return;
    }
    if (!pendingRoute && !isComboScreenPosition(form.screenPosition)) {
      setFormError("Choose a screen position.");
      return;
    }
    if (form.route.length > 2000 || form.name.length > 160 || form.screenPosition.length > 100) {
      setFormError("The combo name, route, or position is too long.");
      return;
    }
    if ((form.starterOverride?.trim().length ?? 0) > 100) {
      setFormError("The starter override must be at most 100 characters.");
      return;
    }
    if ((form.editorName?.length ?? 0) > 160 || (form.editorNotes?.length ?? 0) > 20) {
      setFormError("An editor field is too long, or the draft has more than 20 editor notes.");
      return;
    }
    onSave(
      {
        ...form,
        difficulty: null,
        characterId: slugComboText(form.characterId),
        supportId: slugComboText(form.supportId),
        name: form.originCatalog ? form.editorName?.trim() || "" : form.name.trim(),
        starter: pendingRoute ? "Pending input" : starter,
        starterOverride: form.starterOverride?.trim() ?? "",
        route,
        ...(form.routeSource
          ? { routeSource: route !== draft.route ? ("manual" as const) : form.routeSource }
          : {}),
        ...(form.recordingDraft ? { recordingDraft: pendingRoute } : {}),
        ...(form.editorNotes
          ? { editorNotes: normalizeComboNoteRanges(form.route, route, form.editorNotes) }
          : {}),
      },
      form.id ? personal : personalForm,
    );
  };
  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <Box component="form" onSubmit={save}>
        <DialogTitle sx={{ color: "info.main" }}>
          {form.originCatalog
            ? "Edit catalog combo locally"
            : form.publishedId
              ? "Edit published local combo"
              : form.id
                ? "Edit my combo"
                : "Add my combo"}
        </DialogTitle>
        <DialogContent dividers>
          {onChooseSubmissionRecording && (
            <Alert
              severity="error"
              sx={{ mb: 2 }}
              action={
                <Button color="inherit" size="small" onClick={onChooseSubmissionRecording}>
                  Link local MP4
                </Button>
              }
            >
              Link an available local MP4 before submitting this combo.
            </Alert>
          )}
          {form.routeSource && (
            <Alert severity="info" sx={{ mb: 2 }}>
              The route is suggested from controller button presses, assuming you face right. The
              route appears when the recording is saved. Trimming the linked MP4 updates it to the
              selected range. Editing the route stops automatic updates so your corrections are
              kept.
            </Alert>
          )}
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))" },
              gap: 2,
              pt: 1,
            }}
          >
            <TextField
              label="Character ID"
              required
              disabled
              value={form.characterId}
              helperText="Current character selection"
            />
            <TextField
              label="Support ID"
              required
              disabled
              value={form.supportId}
              helperText="Current support selection"
            />
            {form.originCatalog ? (
              <TextField
                label="Editor name (public)"
                value={form.editorName ?? ""}
                onChange={(e) => update("editorName", e.target.value)}
              />
            ) : form.id ? (
              <TextField
                label="My combo name"
                value={form.name}
                onChange={(e) => update("name", e.target.value)}
              />
            ) : null}
            <TextField
              label="Route"
              required={!form.recordingDraft}
              value={form.route}
              onChange={(e) => update("route", e.target.value)}
              error={Boolean(routeError)}
              helperText={
                routeError ??
                `Saved routes use one space between moves; ~ marks a stance followup. Inputs use casing like 2B and j.2C. Input starter: ${comboStarterFromRoute(form.route, form.publishedBase?.starterIsNonAttackStance ?? false) || "Enter a route"}`
              }
              sx={{ gridColumn: { sm: "span 2" } }}
            />
            <TextField
              label="Starter move override"
              value={form.starterOverride ?? ""}
              onChange={(e) => update("starterOverride", e.target.value)}
              helperText="Optional. Name the move that came out when the first route input produced a different move."
              slotProps={{ htmlInput: { maxLength: 100 } }}
              sx={{ gridColumn: { sm: "span 2" } }}
            />
            {form.route && form.route !== formatComboRoute(form.route) && (
              <Button
                size="small"
                color="info"
                onClick={() => {
                  setForm((old) => {
                    if (!old) return old;
                    const route = formatComboRoute(old.route);
                    return {
                      ...old,
                      route,
                      ...(old.editorNotes
                        ? {
                            editorNotes: normalizeComboNoteRanges(
                              old.route,
                              route,
                              old.editorNotes,
                            ),
                          }
                        : {}),
                    };
                  });
                  setFormError("");
                }}
                sx={{ justifySelf: "start" }}
              >
                Format route
              </Button>
            )}
            <SelectField
              label="Screen position"
              value={form.screenPosition}
              error={positionInvalid}
              helperText={
                positionInvalid ? "Choose a position before submitting or publishing." : undefined
              }
              width={0}
              options={comboScreenPositions
                .map((position): [string, string] => [
                  position,
                  position[0].toUpperCase() + position.slice(1),
                ])
                .concat([["", "Choose a position"]])}
              onChange={(value) => update("screenPosition", value)}
            />
            <TextField
              label="Damage"
              value={form.damage}
              error={Boolean(damageError)}
              helperText={damageError}
              onChange={(e) => update("damage", e.target.value)}
            />
            <ComboCharacterCompatibilityFields
              value={form.characterCompatibility ?? form.publishedBase?.characterCompatibility}
              onChange={(value) => update("characterCompatibility", value)}
            />
            <TextField
              label="Pips"
              type="number"
              value={form.pips}
              onChange={(e) => update("pips", Math.max(0, Number(e.target.value) || 0))}
              slotProps={{ htmlInput: { min: 0 } }}
            />
            <TextField
              label="Flow"
              type="number"
              value={form.flow}
              onChange={(e) => update("flow", Math.max(0, Number(e.target.value) || 0))}
              slotProps={{ htmlInput: { min: 0 } }}
            />
            {Boolean(form.id || form.originCatalog) && (
              <SelectField
                label="Hitconfirm"
                value={form.hitconfirm}
                width={0}
                options={[
                  ["unknown", "Unknown"],
                  ["yes", "Yes"],
                  ["no", "No"],
                ]}
                onChange={(v) => update("hitconfirm", v as ConfirmFact)}
              />
            )}
            {Boolean(form.id || form.originCatalog) && (
              <FormControlLabel
                control={
                  <Switch
                    color="info"
                    checked={form.counterhit}
                    onChange={(e) => update("counterhit", e.target.checked)}
                  />
                }
                label="Requires counterhit"
              />
            )}
            {Boolean(form.id || form.originCatalog) && (
              <TextField
                label="YouTube URL (for editor submission)"
                value={form.youtubeUrl}
                onChange={(e) => update("youtubeUrl", e.target.value)}
                sx={{ gridColumn: { sm: "span 2" } }}
              />
            )}
            {form.publishedId && (
              <>
                <Divider sx={{ gridColumn: "1 / -1" }} />
                <Typography variant="subtitle2" sx={{ gridColumn: "1 / -1" }}>
                  Public fields for this revision
                </Typography>
                {!form.originCatalog && (
                  <TextField
                    label="Editor name (public)"
                    value={form.editorName ?? ""}
                    onChange={(e) => update("editorName", e.target.value)}
                  />
                )}
                <SelectField
                  label="Editor difficulty"
                  value={String(form.editorDifficulty ?? "")}
                  width={0}
                  options={[
                    ["", "Unrated"],
                    ...[1, 2, 3, 4, 5].map((n): [string, string] => [String(n), String(n)]),
                  ]}
                  onChange={(value) => update("editorDifficulty", value ? Number(value) : null)}
                />
                <SelectField
                  label="Routing mode"
                  value={form.routingMode ?? "autopilot"}
                  width={0}
                  options={[
                    ["autopilot", "Autopilot"],
                    ["unique", "Unique routing"],
                  ]}
                  onChange={(value) => update("routingMode", value as "autopilot" | "unique")}
                />
                <Box sx={{ gridColumn: "1 / -1" }}>
                  <Typography variant="subtitle2" sx={{ mb: 1 }}>
                    Editor notes
                  </Typography>
                  <Stack spacing={1}>
                    {(form.editorNotes ?? []).map((note, index) => (
                      <Paper key={note.id} variant="outlined" sx={{ p: 1 }}>
                        <Stack spacing={1}>
                          <TextField
                            size="small"
                            label={`Note ${index + 1}`}
                            value={note.text}
                            onChange={(event) =>
                              update(
                                "editorNotes",
                                (form.editorNotes ?? []).map((current, position) =>
                                  position === index
                                    ? { ...current, text: event.target.value }
                                    : current,
                                ),
                              )
                            }
                            multiline
                            minRows={2}
                          />
                          <SelectField
                            label="Category"
                            value={note.category}
                            options={[
                              ["general", "General"],
                              ["execution", "Execution"],
                              ["situational", "Situational"],
                            ]}
                            onChange={(value) =>
                              update(
                                "editorNotes",
                                (form.editorNotes ?? []).map((current, position) =>
                                  position === index
                                    ? {
                                        ...current,
                                        category: value as "general" | "execution" | "situational",
                                      }
                                    : current,
                                ),
                              )
                            }
                          />
                          {note.range && (
                            <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                              <Typography
                                variant="caption"
                                color={
                                  comboNoteRangeOffsets(form.route, note.range)
                                    ? "text.secondary"
                                    : "error"
                                }
                              >
                                Attached to “{note.range.excerpt}”
                                {!comboNoteRangeOffsets(form.route, note.range) &&
                                  " · no longer matches the route"}
                              </Typography>
                              <Button
                                type="button"
                                size="small"
                                color="info"
                                onClick={() =>
                                  update(
                                    "editorNotes",
                                    (form.editorNotes ?? []).map((current, position) => {
                                      if (position !== index) return current;
                                      const { range: _range, ...withoutRange } = current;
                                      return withoutRange;
                                    }),
                                  )
                                }
                              >
                                Clear segment
                              </Button>
                            </Stack>
                          )}
                          <Button
                            type="button"
                            size="small"
                            color="error"
                            onClick={() =>
                              update(
                                "editorNotes",
                                (form.editorNotes ?? []).filter(
                                  (_, position) => position !== index,
                                ),
                              )
                            }
                          >
                            Remove note
                          </Button>
                        </Stack>
                      </Paper>
                    ))}
                    <Button
                      type="button"
                      size="small"
                      variant="contained"
                      color="info"
                      onClick={() =>
                        update("editorNotes", [
                          ...(form.editorNotes ?? []),
                          {
                            id: `local-note-${crypto.randomUUID()}`,
                            text: "",
                            category: "general",
                          },
                        ])
                      }
                    >
                      Add editor note
                    </Button>
                  </Stack>
                </Box>
              </>
            )}
          </Box>
          {formError && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {formError}
            </Alert>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" color="info" disabled={!form.route.trim()}>
            {form.publishedId ? "Save local revision" : "Save local combo"}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

type PublishForm = {
  backendId: string;
  name: string;
  difficulty: string;
  youtubeUrl: string;
  moveIds: string;
  note: string;
  routingMode: "autopilot" | "unique";
};
export function initialPublisherForm(
  item: ComboItem,
  linkedYouTubeUrl = "",
  removedVideoIds: readonly string[] = [],
): PublishForm {
  if (!item.local) throw new Error("Only local combos can be submitted.");
  const local = item.local;
  const base = local.publishedBase;
  const name = local.editorName ?? base?.name ?? "";
  return {
    backendId:
      local.publishedId ??
      slugComboText(
        `${item.characterId}-${item.supportId}-${name || local.name || item.route}-${item.screenPosition}-${item.damage}`,
      )
        .slice(0, 100)
        .replace(/-+$/, ""),
    name,
    difficulty: String(local.editorDifficulty ?? base?.difficulty ?? ""),
    youtubeUrl: comboYouTubeVideo(item, linkedYouTubeUrl, removedVideoIds)?.url ?? "",
    moveIds: (local.moveIds ?? base?.moveIds ?? []).join("\n"),
    note: "",
    routingMode: local.routingMode ?? base?.routingMode ?? "autopilot",
  };
}
export function publisherDraft(
  item: ComboItem,
  form: PublishForm,
  candidateSubmissionId = "",
): PublishComboDraft {
  if (!item.local) throw new Error("Only local combos can be submitted.");
  const base = item.local.publishedBase;
  const baseNotes = item.local.editorNotes ?? normalizeComboNotes(base?.notes);
  let noteId = baseNotes.length + 1;
  while (baseNotes.some((note) => note.id === `editor-note-${noteId}`)) noteId += 1;
  const notes = form.note.trim()
    ? [
        ...baseNotes,
        { id: `editor-note-${noteId}`, category: "general" as const, text: form.note.trim() },
      ]
    : baseNotes;
  const mechanics = (base?.mechanics ?? []).filter(
    (value) =>
      !/^(?:requires\s+)?counterhit$/i.test(value.trim()) &&
      !/initial conversion hitconfirmable/i.test(value),
  );
  return {
    schemaVersion: 1,
    source: "labatar-combos-page",
    warnings: ["Review all public fields before publishing."],
    expectedRevision: item.local.publishedId ? item.local.publishedRevision : 0,
    combo: {
      id: form.backendId,
      ...((item.local.candidateOriginId ?? base?.sourceCandidateId ?? candidateSubmissionId)
        ? {
            sourceCandidateId:
              item.local.candidateOriginId ?? base?.sourceCandidateId ?? candidateSubmissionId,
          }
        : {}),
      characterId: item.characterId,
      supportId: item.supportId,
      ...(form.name.trim() ? { name: form.name.trim() } : {}),
      ...(form.difficulty ? { difficulty: Number(form.difficulty) } : {}),
      route: item.route,
      ...((item.local?.starterOverride ?? base?.starterOverride)?.trim()
        ? { starterOverride: (item.local?.starterOverride ?? base?.starterOverride)?.trim() }
        : {}),
      ...(base?.starterIsNonAttackStance ? { starterIsNonAttackStance: true } : {}),
      ...(form.routingMode === "unique" ? { routingMode: "unique" } : {}),
      characterCompatibility: item.local.characterCompatibility ?? base?.characterCompatibility,
      moveIds: form.moveIds
        .split(/\r?\n/)
        .map((value) => value.trim())
        .filter(Boolean),
      screenPosition: item.screenPosition,
      damage: item.damage,
      ...(notes.length ? { notes } : {}),
      resourceCosts: { ...base?.resourceCosts, pips: item.pips, flow: item.flow },
      mechanics: [
        ...mechanics,
        ...(item.counterhit === "yes" ? ["Requires counterhit"] : []),
        ...(item.hitconfirm === "yes" ? ["Initial conversion hitconfirmable"] : []),
      ],
      youtubeUrl: form.youtubeUrl.trim(),
      startSeconds: base?.startSeconds ?? 0,
    },
  };
}

function PublishDialog({
  item,
  candidateSubmissionId,
  linkedRecording,
  linkedYouTubeUrl,
  removedYouTubeVideoIds,
  onClose,
  onPublished,
  onYouTubeUploaded,
  onVideoLinked,
}: {
  item: ComboItem | null;
  candidateSubmissionId: string;
  linkedRecording: RecordedVideo | null;
  linkedYouTubeUrl: string;
  removedYouTubeVideoIds: readonly string[];
  onClose: () => void;
  onPublished: (id: string, revision: number, draft: PublishComboDraft) => void;
  onYouTubeUploaded: (url: string) => void;
  onVideoLinked: () => Promise<void>;
}) {
  const [form, setForm] = useState<PublishForm | null>(null);
  const [review, setReview] = useState<PublishComboDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [uploadNotice, setUploadNotice] = useState("");
  const [youtubeConnected, setYoutubeConnected] = useState(false);
  const [youtubeChecking, setYoutubeChecking] = useState(false);
  const [youtubeTitle, setYoutubeTitle] = useState("");
  const [youtubeDescription, setYoutubeDescription] = useState("");
  const [madeForKids, setMadeForKids] = useState(false);
  useEffect(() => {
    setReview(null);
    setError("");
    setUploadError("");
    setUploadNotice("");
    setYoutubeTitle(item ? candidateRecordingTitle(item) : "");
    setYoutubeDescription(item ? `${item.characterId} / ${item.supportId}\n${item.route}` : "");
    setMadeForKids(false);
    setForm(
      item?.local ? initialPublisherForm(item, linkedYouTubeUrl, removedYouTubeVideoIds) : null,
    );
  }, [item?.id]);
  useEffect(() => {
    const fallback = item
      ? comboYouTubeVideo(item, linkedYouTubeUrl, removedYouTubeVideoIds)?.url
      : "";
    if (fallback)
      setForm((old) => (old && !old.youtubeUrl ? { ...old, youtubeUrl: fallback } : old));
  }, [item?.candidate?.youtubeUrl, linkedYouTubeUrl, removedYouTubeVideoIds]);
  useEffect(() => {
    setYoutubeConnected(false);
    if (!item || !linkedRecording) {
      setYoutubeChecking(false);
      return;
    }
    let cancelled = false;
    setYoutubeChecking(true);
    void window.electronAPI?.recordings
      .getYouTubeUploadStatus({ destination: "combos" })
      .then((status) => {
        if (!cancelled) setYoutubeConnected(status.connected);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setYoutubeChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, [item?.id, linkedRecording?.id]);
  const update = (key: keyof PublishForm, value: string) => {
    setForm((old) => (old ? ({ ...old, [key]: value } as PublishForm) : old));
    setReview(null);
  };
  const connectYouTube = async () => {
    setBusy(true);
    setUploadError("");
    try {
      const status = await window.electronAPI!.recordings.connectYouTube({ destination: "combos" });
      setYoutubeConnected(status.connected);
    } catch (reason) {
      setUploadError(reason instanceof Error ? reason.message : "Could not connect YouTube.");
    } finally {
      setBusy(false);
    }
  };
  const uploadLinkedMp4 = async () => {
    if (!item || !linkedRecording) return;
    const routeError = comboRouteFormatError(item.route);
    if (routeError) {
      setUploadError(`Format the combo route before uploading: ${routeError}`);
      return;
    }
    setBusy(true);
    setUploadError("");
    setUploadNotice("");
    try {
      const result = await window.electronAPI!.recordings.uploadToYouTube({
        destination: "combos",
        recordingId: linkedRecording.id,
        title: youtubeTitle.trim() || candidateRecordingTitle(item),
        description: youtubeDescription.trim(),
        tags: [],
        privacyStatus: "unlisted",
        madeForKids,
      });
      update("youtubeUrl", result.url);
      onYouTubeUploaded(result.url);
      setUploadNotice("MP4 uploaded to YouTube. Review the URL below before publishing.");
      try {
        savePendingYouTubeUpload({
          recordingId: linkedRecording.id,
          fileName: linkedRecording.name,
          url: result.url,
        });
      } catch {
        // The recording metadata still stores the link when browser storage is unavailable.
      }
      try {
        await window.electronAPI!.recordings.setYouTubeLink({
          recordingId: linkedRecording.id,
          url: result.url,
          keepLocalVideo: true,
        });
        try {
          forgetPendingYouTubeUpload(linkedRecording.id);
        } catch {
          // The recording link was saved even if browser storage is unavailable.
        }
        await onVideoLinked();
      } catch (reason) {
        setUploadError(
          `YouTube upload succeeded, but saving the link to the recording failed. The URL is ${result.url}. ${reason instanceof Error ? reason.message : ""}`,
        );
      }
    } catch (reason) {
      setUploadError(
        reason instanceof Error ? reason.message : "Could not upload the MP4 to YouTube.",
      );
      try {
        const status = await window.electronAPI!.recordings.getYouTubeUploadStatus({
          destination: "combos",
        });
        setYoutubeConnected(status.connected);
      } catch {
        // Keep the upload error visible if status cannot be checked.
      }
    } finally {
      setBusy(false);
    }
  };
  const prepare = () => {
    if (!item || !form) return;
    const routeError = comboRouteFormatError(item.route);
    if (routeError) return setError(routeError);
    if (
      item.local?.publishedId &&
      (!Number.isSafeInteger(item.local.publishedRevision) ||
        Number(item.local.publishedRevision) < 1)
    )
      return setError("This local revision has no valid base revision. Refresh the catalog first.");
    if (item.local?.publishedId && form.backendId !== item.local.publishedId)
      return setError("A catalog revision must keep its original backend ID.");
    if (!/^[a-z0-9][a-z0-9-]{0,99}$/.test(form.backendId))
      return setError("Use a lowercase backend ID with letters, numbers, and hyphens.");
    if (form.name.trim().length > 160)
      return setError("Editor name must be at most 160 characters.");
    if (
      !item.route.trim() ||
      item.route.length > 2000 ||
      !item.damage.trim() ||
      item.damage.length > 100 ||
      !isComboScreenPosition(item.screenPosition)
    )
      return setError("Complete the route and damage, and choose a valid screen position.");
    if (form.note.trim().length > 1000)
      return setError("Editor note must be at most 1000 characters.");
    const notes = item.local?.editorNotes ?? normalizeComboNotes(item.local?.publishedBase?.notes);
    if (
      notes.length > 20 ||
      notes.some(
        (note) =>
          !note.text.trim() ||
          note.text.length > 1000 ||
          (note.range && !comboNoteRangeOffsets(item.route, note.range)),
      )
    )
      return setError(
        "Review editor notes before publishing. A note may be empty, too long, or attached to a route segment that changed.",
      );
    if (form.note.trim() && notes.length >= 20)
      return setError("A combo can have at most 20 editor notes.");
    try {
      const url = new URL(form.youtubeUrl);
      const videoId =
        url.hostname === "youtu.be" ? url.pathname.slice(1) : url.searchParams.get("v");
      if (
        url.protocol !== "https:" ||
        !["youtu.be", "www.youtube.com", "youtube.com", "m.youtube.com"].includes(url.hostname) ||
        !/^[\w-]{11}$/.test(videoId ?? "")
      )
        throw new Error("Add a valid HTTPS YouTube video URL.");
    } catch {
      return setError("Add a valid HTTPS YouTube video URL.");
    }
    const moveIds = form.moveIds
      .split(/\r?\n/)
      .map((value) => value.trim())
      .filter(Boolean);
    if (moveIds.length > 100 || moveIds.some((id) => !/^[a-z0-9][a-z0-9-]{0,99}$/.test(id)))
      return setError(
        "This combo contains invalid catalog references and cannot be published from this page.",
      );
    setError("");
    setReview(publisherDraft(item, form, candidateSubmissionId));
  };
  const publish = async () => {
    if (!review) return;
    const publisher = window.electronAPI?.catalogPublisher;
    if (!publisher) return setError("Publishing requires the desktop app.");
    setBusy(true);
    setError("");
    try {
      const result = await publisher.publishCombo(review);
      if (!result.cancelled) onPublished(result.id, result.revision, review);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message.replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/, "")
          : "Could not publish the combo.",
      );
    } finally {
      setBusy(false);
    }
  };
  const existingNotes = normalizeComboNotes(
    item?.local?.editorNotes ?? item?.local?.publishedBase?.notes,
  );
  return (
    <Dialog open={Boolean(item)} onClose={busy ? undefined : onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ color: "secondary.main" }}>
        {item?.local?.needsCatalogPublication
          ? "Publish candidate"
          : item?.local?.publishedId
            ? "Publish local revision"
            : "Submit local combo to catalog"}
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Typography variant="body2" color="text.secondary">
            Only server-authorized editors can publish. Your personal status, tags, ratings, and
            notes are excluded.
          </Typography>
          <TextField
            label="Backend combo ID"
            value={form?.backendId ?? ""}
            onChange={(e) => update("backendId", e.target.value)}
            disabled={Boolean(item?.local?.publishedId)}
          />
          <TextField
            label="Editor name (public, optional)"
            value={form?.name ?? ""}
            onChange={(e) => update("name", e.target.value)}
          />
          <SelectField
            label="Editor difficulty"
            value={form?.difficulty ?? ""}
            options={[
              ["", "Unrated"],
              ...[1, 2, 3, 4, 5].map((n): [string, string] => [String(n), String(n)]),
            ]}
            onChange={(v) => update("difficulty", v)}
          />
          <TextField
            label="YouTube URL (required)"
            value={form?.youtubeUrl ?? ""}
            onChange={(e) => update("youtubeUrl", e.target.value)}
            helperText={
              !form?.youtubeUrl && item?.candidate
                ? "Upload this candidate to YouTube first, or paste its YouTube URL."
                : undefined
            }
          />
          {linkedRecording && (
            <Paper variant="outlined" sx={{ p: 1.5 }}>
              <Stack spacing={1.5}>
                <Typography variant="subtitle2">Upload linked MP4 to YouTube</Typography>
                <Typography variant="body2" color="text.secondary">
                  {linkedRecording.name}. Uploads as unlisted and fills the YouTube URL above.
                </Typography>
                <TextField
                  size="small"
                  label="Video title"
                  value={youtubeTitle}
                  onChange={(event) => setYoutubeTitle(event.target.value)}
                  disabled={busy}
                />
                <TextField
                  size="small"
                  label="Description"
                  multiline
                  minRows={2}
                  value={youtubeDescription}
                  onChange={(event) => setYoutubeDescription(event.target.value)}
                  disabled={busy}
                />
                <FormControlLabel
                  control={
                    <Switch
                      checked={madeForKids}
                      onChange={(event) => setMadeForKids(event.target.checked)}
                      disabled={busy}
                    />
                  }
                  label="Made for kids"
                />
                <Button
                  variant={youtubeConnected ? "contained" : "outlined"}
                  color={youtubeConnected ? "secondary" : "primary"}
                  onClick={() => void (youtubeConnected ? uploadLinkedMp4() : connectYouTube())}
                  disabled={busy || youtubeChecking}
                  sx={{ alignSelf: "flex-start" }}
                >
                  {busy
                    ? "Working…"
                    : youtubeChecking
                      ? "Checking YouTube account…"
                      : youtubeConnected
                        ? "Upload linked MP4 as unlisted"
                        : "Connect combos YouTube account"}
                </Button>
                {uploadNotice && <Alert severity="success">{uploadNotice}</Alert>}
                {uploadError && <Alert severity="error">{uploadError}</Alert>}
              </Stack>
            </Paper>
          )}
          <SelectField
            label="Routing mode"
            value={form?.routingMode ?? "autopilot"}
            options={[
              ["autopilot", "Autopilot"],
              ["unique", "Unique routing"],
            ]}
            onChange={(v) => update("routingMode", v)}
          />
          <TextField
            label="Additional editor note (public, optional)"
            multiline
            minRows={2}
            value={form?.note ?? ""}
            onChange={(e) => update("note", e.target.value)}
          />
          {existingNotes.length > 0 && (
            <Paper variant="outlined" sx={{ p: 1.5 }}>
              <Typography variant="subtitle2">Existing editor notes in this payload</Typography>
              {existingNotes.map((note) => (
                <Typography key={note.id} variant="body2" sx={{ overflowWrap: "anywhere" }}>
                  {note.text}
                </Typography>
              ))}
            </Paper>
          )}
          <Button variant="outlined" color="secondary" onClick={prepare}>
            Review combo details
          </Button>
          {error && <Alert severity="error">{error}</Alert>}
          {review && (
            <Paper variant="outlined" sx={{ p: 2, maxHeight: 300, overflow: "auto" }}>
              <Box
                component="pre"
                sx={{ m: 0, whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontSize: 12 }}
              >
                {JSON.stringify({ ...review.combo, moveIds: undefined }, null, 2)}
              </Box>
            </Paper>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button
          variant="contained"
          color="secondary"
          onClick={() => void publish()}
          disabled={!review || busy}
        >
          {busy
            ? "Publishing…"
            : item?.local?.needsCatalogPublication
              ? "Publish candidate"
              : "Publish reviewed combo"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export function CombosPage({
  active,
  readOnly = false,
  getScopePortrait,
  characterId,
  supportId,
  onSelectionChange,
  onSourceDataChange,
}: {
  active: boolean;
  readOnly?: boolean;
  getScopePortrait: GetScopePortrait;
  characterId?: string;
  supportId?: string;
  onSelectionChange?: (selection: { characterId: string; supportId: string }) => void;
  onSourceDataChange?: (localCombos: LocalCombo[], candidates: ComboCandidate[]) => void;
}) {
  const { state: obsState, settings: obsSettings, busy: obsBusy, moveCapture } = useObsRecording();
  const [controllerBindings, setControllerBindings] = useState<ControllerBindings | null>(null);
  const [controllerBindingsOpen, setControllerBindingsOpen] = useState(false);
  const [controllerBindingsBusy, setControllerBindingsBusy] = useState(false);
  const [controllerBindingsError, setControllerBindingsError] = useState("");
  useEffect(() => {
    if (readOnly || !window.electronAPI?.obs) return;
    let cancelled = false;
    window.electronAPI.obs.getComboInputBindings().then(
      (bindings) => {
        if (!cancelled) setControllerBindings(bindings);
      },
      (reason) => {
        if (!cancelled)
          setControllerBindingsError(reason instanceof Error ? reason.message : String(reason));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [readOnly]);
  const [catalog, setCatalog] = useState<PublishedCatalog | null>(null);
  const catalogRef = useRef(catalog);
  catalogRef.current = catalog;
  const unpublishedCatalogRevisionsRef = useRef(new Map<string, number>());
  const [refreshing, setRefreshing] = useState(false);
  const [catalogError, setCatalogError] = useState("");
  const [catalogDeleteBusyId, setCatalogDeleteBusyId] = useState<string | null>(null);
  const [catalogDeleteError, setCatalogDeleteError] = useState("");
  const catalogDeleteInFlightRef = useRef(false);
  const [workspace, setWorkspace] = useState<ComboWorkspaceData>(() =>
    readOnly ? emptyComboWorkspace() : readComboWorkspace(),
  );
  const workspaceRef = useRef(workspace);
  workspaceRef.current = workspace;
  const [storageError, setStorageError] = useState("");
  const [savedSelection] = useState(() => (readOnly ? null : readSelectedCombo()));
  const [tab, setTab] = useState<"gameplan" | "raw">("gameplan");
  const [selectedId, setSelectedId] = useState<string | null>(savedSelection?.id ?? null);
  const [pendingOpenComboId, setPendingOpenComboId] = useState<string | null>(null);
  useEffect(() => {
    const openCombo = (event: Event) => {
      const id = (event as CustomEvent<unknown>).detail;
      if (typeof id === "string") setPendingOpenComboId(id);
    };
    window.addEventListener(characterTechOpenComboEvent, openCombo);
    return () => window.removeEventListener(characterTechOpenComboEvent, openCombo);
  }, []);
  useEffect(() => {
    if (readOnly || !characterId) return;
    setWorkspace((old) =>
      old.characterId === characterId && old.supportId === (supportId ?? "")
        ? old
        : { ...old, characterId, supportId: supportId ?? "", starter: "" },
    );
  }, [characterId, supportId, readOnly]);
  const [localEditor, setLocalEditor] = useState<{
    draft: LocalCombo;
    highlightSubmissionFields: boolean;
    submissionSourceId: string | null;
  } | null>(null);
  const localDraft = localEditor?.draft ?? null;
  const submissionSourceId = localEditor?.submissionSourceId;
  const [routeAudit, setRouteAudit] = useState<
    | { id: string; source: ComboItem["source"]; route: string; suggested: string; error: string }[]
    | null
  >(null);
  const [routeAuditScope, setRouteAuditScope] = useState<"local" | "all">("local");
  const [routeAuditCheckedCount, setRouteAuditCheckedCount] = useState(0);
  const [routeAuditChecking, setRouteAuditChecking] = useState(false);
  const [publishId, setPublishId] = useState<string | null>(null);
  const [upstreamCandidates, setUpstreamCandidates] = useState<ComboCandidate[]>([]);
  const [candidatesLoaded, setCandidatesLoaded] = useState(false);
  useEffect(() => {
    onSourceDataChange?.(workspace.localCombos, candidatesLoaded ? upstreamCandidates : []);
  }, [onSourceDataChange, workspace.localCombos, candidatesLoaded, upstreamCandidates]);
  const [candidatesLoading, setCandidatesLoading] = useState(false);
  const [candidateSubmitting, setCandidateSubmitting] = useState(false);
  const [candidateRequestingAccess, setCandidateRequestingAccess] = useState(false);
  const [candidateAccessDenied, setCandidateAccessDenied] = useState(false);
  const candidateAccessCheckId = useRef(0);
  const [candidateProgress, setCandidateProgress] = useState<number | null>(null);
  const [candidateError, setCandidateError] = useState("");
  const [candidateDownloadError, setCandidateDownloadError] = useState("");
  const [candidateSaving, setCandidateSaving] = useState(false);
  const candidateRefreshIdRef = useRef(0);
  const candidateSignInDismissedRef = useRef(false);
  const candidateDownloadsInFlightRef = useRef(new Map<string, Promise<string>>());
  const candidateCleanupInFlight = useRef(new Set<string>());
  const [candidateCleanupTick, setCandidateCleanupTick] = useState(0);
  const [statusFilter, setStatusFilter] = useState("gameplan");
  const [candidateOnly, setCandidateOnly] = useState(false);
  const [tagFilter, setTagFilter] = useState("all");
  const [raw, setRaw] = useState(emptyRaw);
  const appliedRawFilters = activeRawFilters(raw);
  const [sort, setSort] = useState<{ column: RawColumn; descending: boolean }>({
    column: "name",
    descending: false,
  });
  const [columns, setColumns] = useState<Set<RawColumn>>(
    () => new Set((readOnly ? browserRawColumns : rawColumns).map(([id]) => id)),
  );
  const [showColumns, setShowColumns] = useState(false);
  const [tagInput, setTagInput] = useState("");
  const [replaceId, setReplaceId] = useState("");
  const [undo, setUndo] = useState<{
    oldId: string;
    nextId: string;
    old?: PersonalComboEntry;
    next?: PersonalComboEntry;
  } | null>(null);
  const [message, setMessage] = useState("");
  const [recordings, setRecordings] = useState<RecordedVideo[]>([]);
  const [recordingsLoaded, setRecordingsLoaded] = useState(false);
  const [recordingsError, setRecordingsError] = useState("");
  const [pendingYouTubeVersion, setPendingYouTubeVersion] = useState(0);
  const [pendingComboRecording, setPendingComboRecording] = useState(() =>
    readOnly ? null : readPendingPageComboRecording(),
  );
  const pendingComboRecordingRef = useRef(pendingComboRecording);
  const [pendingComboLabRecording, setPendingComboLabRecording] = useState(() =>
    readOnly ? null : readPendingComboLabRecording(),
  );
  const pendingComboLabRecordingRef = useRef(pendingComboLabRecording);
  const itemByIdRef = useRef(new Map<string, ComboItem>());
  const [comboRecordingBusy, setComboRecordingBusy] = useState(false);
  const [comboLabBusy, setComboLabBusy] = useState(false);
  const [comboLabStatus, setComboLabStatus] = useState<{
    severity: "success" | "warning" | "error";
    message: string;
  } | null>(null);
  const [comboRecordingStatus, setComboRecordingStatus] = useState<{
    severity: "success" | "error";
    message: string;
  } | null>(null);
  const [recordingPickerId, setRecordingPickerId] = useState<string | null>(null);
  const [importingMp4, setImportingMp4] = useState(false);
  const [pendingRecordingChange, setPendingRecordingChange] = useState<{
    comboId: string;
    previousLink: ComboRecordingLink;
    nextRecording: RecordedVideo | null;
  } | null>(null);
  const [recordingChangeBusy, setRecordingChangeBusy] = useState(false);
  const [recordingChangeError, setRecordingChangeError] = useState("");
  const saveFetchedCandidateRecordings = useCallback(
    async (candidates: ComboCandidate[], refreshId: number) => {
      const candidateApi = window.electronAPI?.comboCandidates;
      const recordingApi = window.electronAPI?.recordings;
      if (!candidateApi || !recordingApi) return;
      const activeCandidates = candidates.filter(
        (candidate) => candidate.status === "pending" || candidate.status === "approved",
      );
      if (activeCandidates.length === 0) return;
      try {
        let library = await recordingApi.list({ analysisScope: "none" });
        const linkedIds = new Map<string, string>();
        const missing = activeCandidates.filter((candidate) => {
          const existing = savedCandidateRecording(
            candidate,
            library.recordings,
            workspaceRef.current.recordingLinks,
          );
          if (!existing) return true;
          linkedIds.set(candidate.id, existing.id);
          return false;
        });
        if (refreshId === candidateRefreshIdRef.current) setCandidateSaving(missing.length > 0);
        const failures: string[] = [];
        let nextIndex = 0;
        const downloadNext = async () => {
          while (nextIndex < missing.length && refreshId === candidateRefreshIdRef.current) {
            const candidate = missing[nextIndex++];
            let pending = candidateDownloadsInFlightRef.current.get(candidate.id);
            if (!pending) {
              pending = candidateApi.download({ id: candidate.id, fileSize: candidate.fileSize });
              candidateDownloadsInFlightRef.current.set(candidate.id, pending);
              void pending
                .finally(() => {
                  if (candidateDownloadsInFlightRef.current.get(candidate.id) === pending)
                    candidateDownloadsInFlightRef.current.delete(candidate.id);
                })
                .catch(() => undefined);
            }
            try {
              linkedIds.set(candidate.id, await pending);
            } catch (reason) {
              failures.push(reason instanceof Error ? reason.message : "Download failed.");
            }
          }
        };
        await Promise.all([downloadNext(), downloadNext()]);
        if (refreshId !== candidateRefreshIdRef.current) return;
        if (missing.length > 0) library = await recordingApi.list({ analysisScope: "none" });
        const available = new Map(library.recordings.map((recording) => [recording.id, recording]));
        for (const recordingId of linkedIds.values()) {
          if (!available.has(recordingId))
            failures.push("A downloaded MP4 did not appear in the recording library.");
        }
        const linkedRecordings = [...linkedIds.entries()]
          .map(([candidateId, recordingId]) => ({
            candidateId,
            recording: available.get(recordingId),
          }))
          .filter(
            (entry): entry is { candidateId: string; recording: RecordedVideo } =>
              entry.recording !== undefined,
          );
        if (linkedRecordings.length > 0) {
          setRecordings((old) => {
            const next = new Map(old.map((recording) => [recording.id, recording]));
            for (const { recording } of linkedRecordings) next.set(recording.id, recording);
            return [...next.values()];
          });
          setWorkspace((old) => {
            const recordingLinks = { ...old.recordingLinks };
            let changed = false;
            for (const { candidateId, recording } of linkedRecordings) {
              const key = `candidate:${candidateId}`;
              const current = recordingLinks[key];
              if (current && available.has(current.recordingId)) continue;
              recordingLinks[key] = { recordingId: recording.id, name: recording.name };
              changed = true;
            }
            return changed ? { ...old, recordingLinks } : old;
          });
        }
        if (failures.length > 0) {
          setCandidateDownloadError(
            `Could not save ${failures.length} candidate MP4${failures.length === 1 ? "" : "s"} to the recording library: ${failures[0]} Refresh candidates to retry.`,
          );
        }
      } catch (reason) {
        if (refreshId === candidateRefreshIdRef.current)
          setCandidateDownloadError(
            reason instanceof Error
              ? reason.message
              : "Could not sync candidate MP4s to the recording library.",
          );
      } finally {
        if (refreshId === candidateRefreshIdRef.current) setCandidateSaving(false);
      }
    },
    [],
  );
  const refreshCandidates = useCallback(async () => {
    const api = window.electronAPI?.comboCandidates;
    if (!api) return;
    const refreshId = ++candidateRefreshIdRef.current;
    setCandidatesLoading(true);
    setCandidateSaving(false);
    setCandidateError("");
    setCandidateDownloadError("");
    try {
      const next = await api.list({ interactive: true });
      if (refreshId !== candidateRefreshIdRef.current) return;
      const publishedCombos = catalogRef.current?.combos ?? [];
      const visible = next.filter(
        (candidate) =>
          !publishedCombos.some((combo) => candidateMatchesPublishedCombo(candidate, combo)),
      );
      setUpstreamCandidates(visible);
      setCandidatesLoaded(true);
      candidateSignInDismissedRef.current = false;
      try {
        sessionStorage.removeItem(candidateSignInDismissedKey);
      } catch {
        // The in-memory flag still controls automatic prompts when storage is unavailable.
      }
      void saveFetchedCandidateRecordings(visible, refreshId);
    } catch (reason) {
      if (refreshId !== candidateRefreshIdRef.current) return;
      if (
        reason instanceof Error &&
        (reason.message.includes("Catalog sign-in was cancelled.") ||
          reason.message.includes("Catalog sign-in timed out."))
      ) {
        candidateSignInDismissedRef.current = true;
        try {
          sessionStorage.setItem(candidateSignInDismissedKey, "1");
        } catch {
          // The in-memory flag still controls automatic prompts when storage is unavailable.
        }
      }
      setCandidateError(
        reason instanceof Error ? reason.message : "Could not load upstream candidates.",
      );
    } finally {
      if (refreshId === candidateRefreshIdRef.current) setCandidatesLoading(false);
    }
  }, [saveFetchedCandidateRecordings]);
  const enableCandidates = () => {
    if (!window.electronAPI?.comboCandidates) return;
    try {
      localStorage.setItem(loadUpstreamCandidatesKey, "1");
    } catch {
      // Optional preference.
    }
    void refreshCandidates();
  };
  const updateCandidate = (candidate: ComboCandidate) =>
    setUpstreamCandidates((old) =>
      old.map((item) => (item.id === candidate.id ? candidate : item)),
    );
  useEffect(() => {
    if (!active || !window.electronAPI?.comboCandidates) return;
    let signInDismissed = candidateSignInDismissedRef.current;
    try {
      signInDismissed ||= sessionStorage.getItem(candidateSignInDismissedKey) === "1";
    } catch {
      // The in-memory flag still controls automatic prompts when storage is unavailable.
    }
    try {
      if (localStorage.getItem(loadUpstreamCandidatesKey) === "1" && !signInDismissed)
        void refreshCandidates();
    } catch {
      // The button still allows a one-time load when local storage is unavailable.
    }
  }, [active, refreshCandidates]);
  useEffect(() => {
    return window.electronAPI?.comboCandidates?.onUploadProgress(
      ({ uploadedBytes, totalBytes }) => {
        setCandidateProgress(Math.round((uploadedBytes / totalBytes) * 100));
      },
    );
  }, []);
  const refreshCandidateUploadAccess = useCallback(async () => {
    const api = window.electronAPI?.comboCandidates;
    if (!api) return;
    const checkId = ++candidateAccessCheckId.current;
    const allowed = await api.uploadAccess().catch(() => null);
    if (checkId === candidateAccessCheckId.current) setCandidateAccessDenied(allowed === false);
  }, []);
  useEffect(() => {
    if (!active || readOnly || candidateSubmitting) return;
    void refreshCandidateUploadAccess();
    const onFocus = () => void refreshCandidateUploadAccess();
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      candidateAccessCheckId.current += 1;
    };
  }, [active, readOnly, candidateSubmitting, refreshCandidateUploadAccess]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    setCatalogError("");
    try {
      const fetched = await fetchPublishedCatalog();
      const next = {
        ...fetched,
        combos: fetched.combos.filter((combo) => {
          const unpublishedRevision = unpublishedCatalogRevisionsRef.current.get(combo.id);
          return (
            unpublishedRevision === undefined ||
            (typeof combo.revision === "number" && combo.revision > unpublishedRevision)
          );
        }),
      };
      setCatalog(next);
      await writePublishedCatalogCache(next).catch(() => undefined);
    } catch (reason) {
      setCatalogError(reason instanceof Error ? reason.message : "Could not load the catalog.");
    } finally {
      setRefreshing(false);
    }
  }, []);
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    void readPublishedCatalogCache()
      .then((cached) => {
        if (!cancelled && cached) setCatalog((old) => old ?? cached);
      })
      .catch(() => undefined);
    void refresh();
    return () => {
      cancelled = true;
    };
  }, [active, refresh]);
  const updatePendingComboRecording = useCallback((next: PendingPageComboRecording | null) => {
    pendingComboRecordingRef.current = next;
    setPendingComboRecording(next);
    try {
      if (next) localStorage.setItem(pendingPageComboRecordingKey, JSON.stringify(next));
      else localStorage.removeItem(pendingPageComboRecordingKey);
    } catch {
      // Keep the association in memory for this session.
    }
  }, []);
  const updatePendingComboLabRecording = useCallback((next: PendingPageComboRecording | null) => {
    pendingComboLabRecordingRef.current = next;
    setPendingComboLabRecording(next);
    try {
      if (next) localStorage.setItem(pendingComboLabRecordingKey, JSON.stringify(next));
      else localStorage.removeItem(pendingComboLabRecordingKey);
    } catch {
      // The current session can still finish while this page remains open.
    }
  }, []);
  const refreshRecordings = useCallback(
    async (finalized?: { sessionId: string; recordingId: string | null }) => {
      const api = window.electronAPI?.recordings;
      if (!api) return;
      try {
        const result = await api.list();
        setRecordings(result.recordings);
        setRecordingsLoaded(true);
        setRecordingsError("");
        const pendingLab = pendingComboLabRecordingRef.current;
        const labRecording = pendingLab
          ? result.recordings.find(
              (item) =>
                (item.source === "manual" && item.sessionId === pendingLab.sessionId) ||
                (finalized?.sessionId === pendingLab.sessionId &&
                  item.id === finalized.recordingId),
            )
          : null;
        let nextWorkspace = workspaceRef.current;
        if (pendingLab && labRecording) {
          nextWorkspace = {
            ...nextWorkspace,
            recordingLinks: {
              ...nextWorkspace.recordingLinks,
              [pendingLab.comboId]: { recordingId: labRecording.id, name: labRecording.name },
            },
          };
        }
        const recordedCombos = nextWorkspace.localCombos.map((combo) => {
          if (combo.routeSource !== "capture") return combo;
          const link = nextWorkspace.recordingLinks[combo.id];
          const recording = result.recordings.find((item) => item.id === link?.recordingId);
          if (!recording?.comboInputCapture || !recording.processedComboInput) return combo;
          const route = recording.processedComboInput.routes[combo.inputFacing ?? "right"];
          if (route.length > 2000) {
            setComboLabStatus({
              severity: "error",
              message: "This clip has too many inputs for a combo route. Trim a shorter range.",
            });
            return combo;
          }
          if (route === combo.route && combo.recordingDraft === !route) return combo;
          return {
            ...combo,
            route,
            starter: route ? comboStarter(route, combo.starterOverride) : "Pending input",
            recordingDraft: !route,
          };
        });
        if (recordedCombos.some((combo, index) => combo !== nextWorkspace.localCombos[index])) {
          const completed = recordedCombos.find(
            (combo, index) =>
              combo !== nextWorkspace.localCombos[index] &&
              nextWorkspace.starter === "Pending input" &&
              Boolean(combo.route),
          );
          nextWorkspace = {
            ...nextWorkspace,
            localCombos: recordedCombos,
            starter: completed?.starter ?? nextWorkspace.starter,
          };
        }
        if (nextWorkspace !== workspaceRef.current) {
          writeComboWorkspace(nextWorkspace);
          workspaceRef.current = nextWorkspace;
          setWorkspace(nextWorkspace);
        }
        if (pendingLab && labRecording) {
          updatePendingComboLabRecording(null);
          const linkedCombo = recordedCombos.find((combo) => combo.id === pendingLab.comboId);
          const suggestedRoute =
            labRecording.processedComboInput?.routes[linkedCombo?.inputFacing ?? "right"];
          setComboLabStatus({
            severity: linkedCombo?.route ? "success" : "warning",
            message:
              suggestedRoute && suggestedRoute.length > 2000
                ? `Linked ${labRecording.name}, but its input route is too long. Trim the recording to a shorter range.`
                : linkedCombo?.route
                  ? `Linked ${labRecording.name} and filled the combo route from its recorded inputs. Trim the video only if you want a shorter range.`
                  : labRecording.processedComboInput
                    ? `Linked ${labRecording.name}, but no route was detected. Check the recorded controller inputs.`
                    : `Linked ${labRecording.name}, but input processing did not finish. Reprocess the recording's inputs to fill its route.`,
          });
        }
        const pending = pendingComboRecordingRef.current;
        if (!pending) return;
        const recording = result.recordings.find(
          (item) =>
            (item.source === "manual" && item.sessionId === pending.sessionId) ||
            (finalized?.sessionId === pending.sessionId && item.id === finalized.recordingId),
        );
        if (!recording) {
          if (finalized?.sessionId === pending.sessionId) {
            setComboRecordingStatus({
              severity: "error",
              message:
                "The finished recording was not found in the library. Find it again or link it manually.",
            });
          }
          return;
        }
        const combo = itemByIdRef.current.get(pending.comboId);
        if (!combo) {
          setComboRecordingStatus({
            severity: "error",
            message: "This combo is no longer on the page. Link the recording manually if needed.",
          });
          updatePendingComboRecording(null);
          return;
        }
        const previousLink = workspaceRef.current.recordingLinks[pending.comboId];
        if (previousLink && previousLink.recordingId !== recording.id) {
          setRecordingChangeError("");
          setPendingRecordingChange({
            comboId: pending.comboId,
            previousLink,
            nextRecording: recording,
          });
          updatePendingComboRecording(null);
          setComboRecordingStatus({
            severity: "success",
            message: `Saved ${recording.name}. Choose whether to replace the current link.`,
          });
          return;
        }
        const linkedWorkspace = {
          ...workspaceRef.current,
          recordingLinks: {
            ...workspaceRef.current.recordingLinks,
            [pending.comboId]: { recordingId: recording.id, name: recording.name },
          },
          snapshots:
            combo.source === "Catalog"
              ? { ...workspaceRef.current.snapshots, [pending.comboId]: catalogSnapshot(combo) }
              : workspaceRef.current.snapshots,
        };
        try {
          writeComboWorkspace(linkedWorkspace);
        } catch {
          setStorageError(
            "Local storage is unavailable. The recording link was not saved; find the finished recording again after storage is available.",
          );
          return;
        }
        workspaceRef.current = linkedWorkspace;
        setWorkspace(linkedWorkspace);
        updatePendingComboRecording(null);
        setComboRecordingStatus({
          severity: "success",
          message: `Linked ${recording.name} to the combo.`,
        });
      } catch (reason) {
        setRecordingsError(reason instanceof Error ? reason.message : "Could not load recordings.");
      }
    },
    [updatePendingComboRecording, updatePendingComboLabRecording],
  );
  useEffect(() => {
    if (!window.electronAPI?.recordings) return;
    void refreshRecordings();
    return window.electronAPI.recordings.onChanged(() => void refreshRecordings());
  }, [refreshRecordings]);
  useEffect(() => {
    const onRecordingRenamed = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          previousId: string;
          recordingId: string;
          name: string;
        }>
      ).detail;
      if (!detail?.previousId || !detail.recordingId) return;
      const recordingLinks = { ...workspaceRef.current.recordingLinks };
      let changed = false;
      for (const [id, link] of Object.entries(recordingLinks)) {
        if (link.recordingId !== detail.previousId) continue;
        recordingLinks[id] = { recordingId: detail.recordingId, name: detail.name };
        changed = true;
      }
      if (!changed) return;
      const nextWorkspace = { ...workspaceRef.current, recordingLinks };
      try {
        writeComboWorkspace(nextWorkspace);
        workspaceRef.current = nextWorkspace;
        setWorkspace(nextWorkspace);
        void refreshRecordings();
      } catch {
        setStorageError("Could not update the renamed recording link.");
      }
    };
    window.addEventListener(comboRecordingRenamedEvent, onRecordingRenamed);
    return () => window.removeEventListener(comboRecordingRenamedEvent, onRecordingRenamed);
  }, [refreshRecordings]);
  useEffect(() => {
    const onClipTrimmed = () => void refreshRecordings();
    window.addEventListener(comboClipTrimmedEvent, onClipTrimmed);
    return () => window.removeEventListener(comboClipTrimmedEvent, onClipTrimmed);
  }, [refreshRecordings]);
  useEffect(() => {
    const onClipExported = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          sourceRecordingId: string;
          recordingId: string;
          name: string;
        }>
      ).detail;
      if (!detail?.recordingId || !detail.sourceRecordingId) return;
      const combo = workspaceRef.current.localCombos.find(
        (item) =>
          Boolean(item.routeSource) &&
          workspaceRef.current.recordingLinks[item.id]?.recordingId === detail.sourceRecordingId,
      );
      if (!combo) return;
      const nextWorkspace = {
        ...workspaceRef.current,
        recordingLinks: {
          ...workspaceRef.current.recordingLinks,
          [combo.id]: { recordingId: detail.recordingId, name: detail.name },
        },
      };
      try {
        writeComboWorkspace(nextWorkspace);
        workspaceRef.current = nextWorkspace;
        setWorkspace(nextWorkspace);
        void refreshRecordings();
      } catch {
        setStorageError("Could not save the exported clip link to your combo.");
      }
    };
    window.addEventListener(comboClipExportedEvent, onClipExported);
    return () => window.removeEventListener(comboClipExportedEvent, onClipExported);
  }, [refreshRecordings]);
  useEffect(() => {
    const changed = () => setPendingYouTubeVersion((version) => version + 1);
    window.addEventListener(pendingYouTubeUploadsChangedEvent, changed);
    return () => window.removeEventListener(pendingYouTubeUploadsChangedEvent, changed);
  }, []);
  useEffect(() => {
    if (!window.electronAPI?.recordings) return;
    return window.electronAPI.recordings.onFinalized((finalized) => {
      if (
        pendingComboRecordingRef.current?.sessionId === finalized.sessionId ||
        pendingComboLabRecordingRef.current?.sessionId === finalized.sessionId
      ) {
        void refreshRecordings(finalized);
      }
    });
  }, [refreshRecordings]);
  useEffect(() => {
    if (readOnly) return;
    try {
      writeComboWorkspace(workspace);
      setStorageError("");
    } catch {
      setStorageError(
        "Local storage is unavailable. Keep this page open or your changes may be lost.",
      );
    }
  }, [readOnly, workspace]);

  const items = useMemo(
    () =>
      mergeCandidateItems(
        comboItems(
          catalog?.combos ?? [],
          catalog?.moves ?? [],
          workspace.localCombos,
          workspace.snapshots,
        ),
        upstreamCandidates,
        workspace.candidateSubmissions,
      ),
    [
      catalog,
      workspace.localCombos,
      workspace.snapshots,
      upstreamCandidates,
      workspace.candidateSubmissions,
    ],
  );
  const locallyEditedCatalogIds = useMemo(
    () =>
      new Set(
        workspace.localCombos
          .filter((combo) => combo.originCatalog && combo.publishedId)
          .map((combo) => combo.publishedId!),
      ),
    [workspace.localCombos],
  );
  const itemById = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);
  itemByIdRef.current = itemById;
  useEffect(() => {
    if (!pendingOpenComboId) return;
    const item = itemById.get(pendingOpenComboId);
    if (!item) return;
    onSelectionChange?.({ characterId: item.characterId, supportId: item.supportId });
    setWorkspace((old) => ({
      ...old,
      characterId: item.characterId,
      supportId: item.supportId,
      starter: item.starter,
    }));
    setStatusFilter("all");
    setCandidateOnly(false);
    setTagFilter("all");
    setSelectedId(item.id);
    setPendingOpenComboId(null);
  }, [pendingOpenComboId, itemById, onSelectionChange]);
  useEffect(() => {
    if (readOnly || !selectedId || !catalog || itemById.has(selectedId)) return;
    if (selectedId.startsWith("candidate:") && !candidatesLoaded) return;
    setSelectedId(null);
  }, [readOnly, selectedId, catalog, itemById, candidatesLoaded]);
  const recheckRoutes = async () => {
    if (routeAuditChecking) return;
    setRouteAuditChecking(true);
    let owner = false;
    try {
      owner = (await window.electronAPI?.catalogPublisher.isOwner()) === true;
    } catch {
      // An unavailable or expired owner session must leave the check local-only.
    }
    const targets = routeAuditTargets(workspace.localCombos, items, owner);
    setRouteAuditScope(owner ? "all" : "local");
    setRouteAuditCheckedCount(targets.length);
    setRouteAudit(
      targets.flatMap((item) => {
        const error = comboRouteFormatError(item.route);
        return error
          ? [
              {
                id: item.id,
                source: item.source,
                route: item.route,
                suggested: formatComboRoute(item.route),
                error,
              },
            ]
          : [];
      }),
    );
    setRouteAuditChecking(false);
  };
  const publicationMatches = useMemo(
    () => candidatePublicationMatches(workspace, catalog?.combos ?? []),
    [workspace.candidateSubmissions, workspace.localCombos, catalog],
  );
  useEffect(() => {
    if (!catalog) return;
    setUpstreamCandidates((old) => {
      const next = old.filter(
        (candidate) =>
          !catalog.combos.some((combo) => candidateMatchesPublishedCombo(candidate, combo)),
      );
      return next.length === old.length ? old : next;
    });
  }, [catalog]);
  useEffect(() => {
    if (readOnly || !catalog) return;
    const promotions = publicationMatches.filter((match) => match.readyToReplace);
    if (!promotions.length) return;
    const selectedPromotion = promotions.find(({ localId }) => localId === selectedId);
    setWorkspace((old) => {
      const next = promotions.reduce(
        (next, { localId, published }) =>
          candidatePublicationMatches(next, [published]).some(
            (match) => match.localId === localId && match.readyToReplace,
          )
            ? replaceLocalComboWithCatalog(next, localId, published)
            : next,
        old,
      );
      return selectedPromotion
        ? {
            ...next,
            characterId: selectedPromotion.published.characterId,
            supportId: selectedPromotion.published.supportId,
            starter: comboStarter(
              selectedPromotion.published.route,
              selectedPromotion.published.starterOverride,
            ),
          }
        : next;
    });
    setSelectedId((old) => promotions.find(({ localId }) => localId === old)?.published.id ?? old);
    setMessage("Published candidate replaced its submitted local draft.");
  }, [catalog, publicationMatches, readOnly, selectedId]);
  const finalizeUploadedCandidate = useCallback(
    async (candidate: ComboCandidate, recording?: RecordedVideo) => {
      const { workspace: next, targetId } = finishUploadedCandidate(
        workspace,
        candidate,
        items,
        recording ? { recordingId: recording.id, name: recording.name } : undefined,
      );
      writeComboWorkspace(next);
      setWorkspace(next);
      setSelectedId((old) => (old === `candidate:${candidate.id}` ? targetId : old));
      setUpstreamCandidates((old) =>
        old.map((item) => (item.id === candidate.id ? candidate : item)),
      );
      await window.electronAPI!.comboCandidates.removeUploaded({ id: candidate.id });
      setUpstreamCandidates((old) => old.filter((item) => item.id !== candidate.id));
      setMessage("Candidate removed. Its combo and YouTube link are saved locally.");
      return targetId;
    },
    [workspace, items],
  );
  const onCandidateChanged = async (candidate: ComboCandidate, recording?: RecordedVideo) => {
    if (candidate.status === "uploaded") {
      candidateCleanupInFlight.current.add(candidate.id);
      setUpstreamCandidates((old) =>
        old.map((item) => (item.id === candidate.id ? candidate : item)),
      );
      try {
        const targetId = await finalizeUploadedCandidate(candidate, recording);
        setSelectedId(targetId);
        setPublishId(targetId);
        setCandidateOnly(false);
        setRaw((old) => (old.source === "Candidate" ? { ...old, source: "Local" } : old));
      } catch (reason) {
        setCandidateError(
          `YouTube upload succeeded, but candidate cleanup needs a retry: ${reason instanceof Error ? reason.message : "Unknown error"}. Refresh candidates to retry.`,
        );
        throw reason;
      } finally {
        candidateCleanupInFlight.current.delete(candidate.id);
      }
    } else {
      updateCandidate(candidate);
    }
  };
  useEffect(() => {
    if (!candidatesLoaded || candidateCleanupInFlight.current.size > 0) return;
    const candidate = upstreamCandidates.find((item) => item.status === "uploaded");
    if (!candidate) return;
    candidateCleanupInFlight.current.add(candidate.id);
    let succeeded = false;
    void finalizeUploadedCandidate(candidate)
      .then(() => {
        succeeded = true;
      })
      .catch((reason) => {
        setCandidateError(
          reason instanceof Error ? reason.message : "Could not finish candidate cleanup.",
        );
      })
      .finally(() => {
        candidateCleanupInFlight.current.delete(candidate.id);
        if (succeeded) setCandidateCleanupTick((old) => old + 1);
      });
  }, [candidatesLoaded, upstreamCandidates, finalizeUploadedCandidate, candidateCleanupTick]);
  const recordingsById = useMemo(
    () => new Map(recordings.map((recording) => [recording.id, recording])),
    [recordings],
  );
  const linkedYouTubeUrlFor = (comboId: string) => {
    if (readOnly) return "";
    const recordingId = workspace.recordingLinks[comboId]?.recordingId ?? "";
    return (
      recordingsById.get(recordingId)?.youtubeUrl || pendingYouTubeUploadUrl(recordingId) || ""
    );
  };
  const mediaGaps = useMemo(
    () =>
      new Map(
        items.map((item): [string, ComboMediaGap] => {
          const link = workspace.recordingLinks[item.id];
          const recording = recordingsById.get(link?.recordingId ?? "") ?? null;
          return [
            item.id,
            comboMediaGap(
              item,
              link,
              recording,
              recordingsLoaded,
              readOnly ? "" : (pendingYouTubeUploadUrl(link?.recordingId ?? "") ?? ""),
              workspace.removedYouTubeVideoIds[item.id] ?? [],
            ),
          ];
        }),
      ),
    [
      items,
      workspace.recordingLinks,
      workspace.removedYouTubeVideoIds,
      recordingsById,
      recordingsLoaded,
      pendingYouTubeVersion,
      readOnly,
    ],
  );
  const gapFor = (id: string): ComboMediaGap => mediaGaps.get(id) ?? null;
  const entry = useCallback(
    (id: string) => workspace.entries[id] ?? emptyPersonalEntry(),
    [workspace.entries],
  );
  const noInputRecordingFor = (id: string) => {
    const link = workspace.recordingLinks[id];
    return comboHasNoInputRecording(link, recordingsById.get(link?.recordingId ?? "") ?? null);
  };
  const tagsFor = (id: string) =>
    noInputRecordingFor(id)
      ? [...new Set([...entry(id).tags, "no input recording"])]
      : entry(id).tags;
  const updateEntry = (id: string, patch: Partial<PersonalComboEntry>) =>
    setWorkspace((old) => ({
      ...old,
      entries: { ...old.entries, [id]: { ...(old.entries[id] ?? emptyPersonalEntry()), ...patch } },
      snapshots:
        itemById.get(id)?.source === "Catalog"
          ? { ...old.snapshots, [id]: catalogSnapshot(itemById.get(id)!) }
          : old.snapshots,
    }));
  useEffect(() => {
    if (readOnly || !catalog) return;
    const missing = items.filter(
      (item) =>
        item.source === "Catalog" && workspace.entries[item.id] && !workspace.snapshots[item.id],
    );
    if (missing.length)
      setWorkspace((old) => ({
        ...old,
        snapshots: {
          ...old.snapshots,
          ...Object.fromEntries(missing.map((item) => [item.id, catalogSnapshot(item)])),
        },
      }));
  }, [catalog, items, readOnly, workspace.entries, workspace.snapshots]);
  const characters = useMemo(
    () =>
      [
        ...new Set([
          ...(readOnly ? [] : roster.map(catalogId)),
          ...items.map((item) => item.characterId),
        ]),
      ].sort(),
    [items, readOnly],
  );
  const preferredItem = items.find((item) => entry(item.id).status === "Using") ?? items[0];
  const character =
    characterId ||
    (characters.includes(workspace.characterId)
      ? workspace.characterId
      : (preferredItem?.characterId ?? characters[0] ?? ""));
  const supports = useMemo(() => {
    const mapped = readOnly
      ? []
      : Object.values(supportMap[displayName(character) as keyof typeof supportMap] ?? {}).map(
          catalogId,
        );
    return [
      ...new Set([
        ...mapped,
        ...items.filter((item) => item.characterId === character).map((item) => item.supportId),
      ]),
    ].sort();
  }, [character, items, readOnly]);
  const support =
    supportId ||
    (supports.includes(workspace.supportId)
      ? workspace.supportId
      : (items.find((item) => item.characterId === character && entry(item.id).status === "Using")
          ?.supportId ??
        items.find((item) => item.characterId === character)?.supportId ??
        supports[0] ??
        ""));
  const starters = useMemo(
    () => comboStarterOptions(items, workspace.entries, character, support, candidateOnly),
    [items, character, support, candidateOnly, workspace.entries],
  );
  const starter = starters.includes(workspace.starter)
    ? workspace.starter
    : (starters.find((value) =>
        items.some(
          (item) =>
            item.characterId === character &&
            item.supportId === support &&
            item.starter === value &&
            entry(item.id).status === "Using",
        ),
      ) ??
      starters[0] ??
      "");
  const scoped = items.filter(
    (item) =>
      item.characterId === character && item.supportId === support && item.starter === starter,
  );
  const scopedForView = candidateOnly
    ? scoped.filter((item) => item.candidate && isActiveCandidate(item.candidate))
    : scoped;
  const newCombos = (readOnly ? [] : scopedForView)
    .filter(
      (item) =>
        !entry(item.id).status &&
        (item.source !== "Candidate" || item.candidate?.status !== "rejected"),
    )
    .sort(
      (left, right) =>
        Number(Boolean(right.candidate)) - Number(Boolean(left.candidate)) ||
        left.name.localeCompare(right.name),
    );
  const tracked = scopedForView.filter((item) => entry(item.id).status);
  const gameplanTags = [...new Set(tracked.flatMap((item) => tagsFor(item.id)))].sort();
  const effectiveTagFilter = gameplanTags.includes(tagFilter) ? tagFilter : "all";
  const shown = readOnly
    ? [...scoped].sort(
        (left, right) =>
          left.name.localeCompare(right.name) || left.route.localeCompare(right.route),
      )
    : tracked.filter(
        (item) =>
          (statusFilter === "gameplan"
            ? entry(item.id).status !== "Dismissed"
            : statusFilter === "all" || entry(item.id).status === statusFilter) &&
          (effectiveTagFilter === "all" || tagsFor(item.id).includes(effectiveTagFilter)),
      );
  const showNewCombos = ["gameplan", "all"].includes(statusFilter) && effectiveTagFilter === "all";
  const positionColumns = comboScreenPositions.map((position) => ({
    position,
    label: position[0].toUpperCase() + position.slice(1),
  }));
  const positionGroups = positionColumns.map(({ position, label }) => ({
    label,
    combos: shown.filter((item) => item.screenPosition.trim().toLowerCase() === position),
    newCombos: showNewCombos
      ? newCombos.filter((item) => item.screenPosition.trim().toLowerCase() === position)
      : [],
  }));
  const otherPositionCombos = shown.filter(
    (item) =>
      !positionColumns.some(
        ({ position }) => item.screenPosition.trim().toLowerCase() === position,
      ),
  );
  const otherPositionNewCombos = showNewCombos
    ? newCombos.filter(
        (item) =>
          !positionColumns.some(
            ({ position }) => item.screenPosition.trim().toLowerCase() === position,
          ),
      )
    : [];
  const filtered = useMemo(
    () =>
      tab === "raw"
        ? items
            .filter((item) =>
              matchesRaw(
                item,
                entry(item.id),
                raw,
                mediaGaps.get(item.id) ?? null,
                tagsFor(item.id),
              ),
            )
            .sort((left, right) => {
              const a = field(
                left,
                entry(left.id),
                sort.column,
                mediaGaps.get(left.id) ?? null,
                tagsFor(left.id),
              );
              const b = field(
                right,
                entry(right.id),
                sort.column,
                mediaGaps.get(right.id) ?? null,
                tagsFor(right.id),
              );
              if (a === null || a === "") return b === null || b === "" ? 0 : 1;
              if (b === null || b === "") return -1;
              const result =
                typeof a === "number" && typeof b === "number"
                  ? a - b
                  : String(a).localeCompare(String(b), undefined, { numeric: true });
              return sort.descending ? -result : result;
            })
        : [],
    [items, entry, raw, sort, mediaGaps, tab],
  );
  useEffect(() => {
    if (!candidatesLoaded || tab !== "raw" || raw.source !== "Candidate") return;
    if (selectedId && filtered.some((item) => item.id === selectedId)) return;
    setSelectedId(filtered[0]?.id ?? null);
  }, [candidatesLoaded, tab, raw.source, selectedId, filtered]);
  useEffect(() => {
    if (readOnly) return;
    try {
      if (selectedId)
        localStorage.setItem(selectedComboStorageKey, JSON.stringify({ id: selectedId, tab }));
      else localStorage.removeItem(selectedComboStorageKey);
    } catch {
      // Selection remains available until this page closes when local storage is unavailable.
    }
  }, [readOnly, selectedId, tab]);
  const selected = itemById.get(selectedId ?? "") ?? null;
  const selectedPublicationConflict = publicationMatches.find(
    ({ localId, readyToReplace }) => localId === selectedId && !readyToReplace,
  );
  const visibleGameplan = [...shown, ...(showNewCombos ? newCombos : [])];
  const activeCandidateCountForStarter = candidatesLoaded
    ? countCandidates(upstreamCandidates, character, support, starter)
    : 0;
  const renderedCandidateIds = new Set(
    [...shown, ...(showNewCombos ? newCombos : [])]
      .filter((item) => item.candidate && isActiveCandidate(item.candidate))
      .map((item) => item.candidate!.id),
  );
  const hiddenCandidateCount = Math.max(
    0,
    activeCandidateCountForStarter - renderedCandidateIds.size,
  );
  const scopeSelected =
    selected && visibleGameplan.some((item) => item.id === selected.id)
      ? selected
      : (shown.find((item) => entry(item.id).status === "Using") ??
        shown[0] ??
        visibleGameplan[0] ??
        null);
  const detail = tab === "gameplan" ? scopeSelected : selected;
  const detailEntry = detail ? entry(detail.id) : emptyPersonalEntry();
  const comparison =
    detail && tab === "raw"
      ? items.filter(
          (item) =>
            item.id !== detail.id &&
            item.characterId === detail.characterId &&
            item.supportId === detail.supportId &&
            item.starter === detail.starter &&
            entry(item.id).status === "Using",
        )
      : [];
  const updateRaw = (key: keyof RawFilters, value: string) =>
    setRaw((old) => ({ ...old, [key]: value }));

  const localComboWithVisibleVideo = (combo: LocalCombo) => {
    const removed = [
      ...(workspace.removedYouTubeVideoIds[combo.id] ?? []),
      ...(workspace.removedYouTubeVideoIds[combo.publishedId ?? ""] ?? []),
    ];
    const videoId = youtubeVideoId(combo.youtubeUrl);
    return videoId && removed.includes(videoId) ? { ...combo, youtubeUrl: "" } : combo;
  };
  const openLocalEdit = (
    combo: LocalCombo,
    highlightRequiredFields = false,
    sourceId: string | null = null,
  ) => {
    setLocalEditor({
      draft: localComboWithVisibleVideo(combo),
      highlightSubmissionFields: highlightRequiredFields,
      submissionSourceId: sourceId,
    });
  };
  const savedRevisionFor = (publishedId: string) =>
    workspace.localCombos.find((combo) => combo.originCatalog && combo.publishedId === publishedId);
  const openRevisionDraft = (
    item: ComboItem,
    highlightRequiredFields = false,
    sourceId: string | null = null,
  ) => {
    if (!item.published) return;
    const existing = savedRevisionFor(item.id);
    if (existing) return openLocalEdit(existing, highlightRequiredFields, sourceId);
    const draft = localRevisionDraft(item, `local-${crypto.randomUUID()}`);
    if (!draft) {
      setMessage(
        "This catalog copy has no revision number. Refresh the catalog before editing it.",
      );
      return;
    }
    openLocalEdit(draft, highlightRequiredFields, sourceId);
  };
  const openSubmissionEditorIfNeeded = (item: ComboItem): boolean => {
    if (!lacksSubmissionDetails(item)) return false;
    setCandidateError("");
    if (item.local) openLocalEdit(item.local, true);
    else if (item.published) openRevisionDraft(item, true);
    else setCandidateError("This combo needs damage and a screen position before submission.");
    return true;
  };
  const requestCatalogPublish = (item: ComboItem) => {
    if (openSubmissionEditorIfNeeded(item)) return;
    setPublishId(item.id);
  };
  const candidateUploadRecording = (comboId: string) => {
    const recording = recordingsById.get(workspace.recordingLinks[comboId]?.recordingId ?? "");
    return recording && isLocalMp4(recording) ? recording : null;
  };
  const saveLocal = (combo: LocalCombo, personal: PersonalComboEntry) => {
    const id = combo.id || `local-${crypto.randomUUID()}`;
    const restoredVideoId = youtubeVideoId(combo.youtubeUrl);
    const inheritedRecordingLink =
      submissionSourceId &&
      !candidateUploadRecording(id) &&
      candidateUploadRecording(submissionSourceId)
        ? workspace.recordingLinks[submissionSourceId]
        : undefined;
    setWorkspace((old) => {
      const entries = { ...old.entries };
      if (combo.originCatalog) delete entries[id];
      else entries[id] = personal;
      const removedYouTubeVideoIds = { ...old.removedYouTubeVideoIds };
      if (combo.originCatalog && combo.publishedId) {
        const inherited = old.removedYouTubeVideoIds[combo.publishedId] ?? [];
        if (inherited.length)
          removedYouTubeVideoIds[id] = [
            ...new Set([...(removedYouTubeVideoIds[id] ?? []), ...inherited]),
          ];
      }
      if (restoredVideoId && removedYouTubeVideoIds[id]?.includes(restoredVideoId)) {
        const remaining = removedYouTubeVideoIds[id].filter(
          (videoId) => videoId !== restoredVideoId,
        );
        if (remaining.length) removedYouTubeVideoIds[id] = remaining;
        else delete removedYouTubeVideoIds[id];
      }
      return {
        ...old,
        localCombos: [...old.localCombos.filter((item) => item.id !== id), { ...combo, id }],
        entries,
        recordingLinks: inheritedRecordingLink
          ? { ...old.recordingLinks, [id]: inheritedRecordingLink }
          : old.recordingLinks,
        removedYouTubeVideoIds,
        characterId: combo.characterId,
        supportId: combo.supportId,
        starter: combo.starter,
      };
    });
    setSelectedId(id);
    setLocalEditor(null);
    setMessage(combo.publishedId ? "Local revision saved." : "Local combo saved.");
  };
  const compatibilityLocal =
    detail?.local ?? (detail?.published ? savedRevisionFor(detail.id) : undefined);
  const compatibilityCandidate =
    detail && !compatibilityLocal && !detail.published ? detail.candidate : undefined;
  const candidateEditor = window.electronAPI?.comboCandidates;
  const canEditCandidateCompatibility =
    candidateEditor?.edit && compatibilityCandidate && isActiveCandidate(compatibilityCandidate);
  const savesCompatibilityAsRevision = Boolean(detail?.published && !detail.local);
  const catalogRevision = detail?.published?.revision;
  const canStageCompatibility =
    Number.isSafeInteger(catalogRevision) && Number(catalogRevision) > 0;
  const compatibilityBaseline = compatibilityLocal
    ? (compatibilityLocal.characterCompatibility ??
      compatibilityLocal.publishedBase?.characterCompatibility)
    : detail?.published
      ? detail.published.characterCompatibility
      : detail?.characterCompatibility;

  const compatibilityEdit: ComboCompatibilityEdit | undefined =
    !readOnly &&
    detail &&
    (compatibilityLocal || canStageCompatibility || canEditCandidateCompatibility)
      ? {
          value: compatibilityBaseline,
          savesLocalRevision: savesCompatibilityAsRevision,
          onSave: async (assignments) => {
            const latestLocal = compatibilityLocal
              ? workspaceRef.current.localCombos.find((combo) => combo.id === compatibilityLocal.id)
              : undefined;
            if (compatibilityLocal && !latestLocal)
              throw new Error("This local combo was removed.");
            const characterCompatibility = applyComboCharacterAssignments(
              latestLocal
                ? (latestLocal.characterCompatibility ??
                    latestLocal.publishedBase?.characterCompatibility)
                : compatibilityBaseline,
              assignments,
            );
            if (!isComboCharacterCompatibility(characterCompatibility)) {
              throw new Error("The matchup lists changed. Review the assignments before saving.");
            }

            if (compatibilityCandidate && candidateEditor) {
              const updated = await candidateEditor.edit({
                id: compatibilityCandidate.id,
                updatedAt: compatibilityCandidate.updatedAt,
                combo: { ...compatibilityCandidate.combo, characterCompatibility },
              });
              updateCandidate(updated);
              setMessage("Candidate matchups saved.");
              return;
            }

            if (latestLocal) {
              setWorkspace((old) => ({
                ...old,
                localCombos: old.localCombos.map((combo) =>
                  combo.id === latestLocal.id ? { ...combo, characterCompatibility } : combo,
                ),
              }));
              setSelectedId(latestLocal.id);
              setMessage("Opponent compatibility saved.");
            } else {
              const draft = localRevisionDraft(detail, `local-${crypto.randomUUID()}`);
              if (!draft) throw new Error("Refresh the catalog before saving a local revision.");
              saveLocal(
                {
                  ...localComboWithVisibleVideo(draft),
                  characterCompatibility,
                },
                emptyPersonalEntry(),
              );
            }
            if (savesCompatibilityAsRevision && tab === "gameplan" && !showNewCombos) {
              setStatusFilter("all");
              setTagFilter("all");
            }
            if (savesCompatibilityAsRevision || detail.candidate) {
              setCandidateOnly(false);
              if (tab === "raw") setRaw((old) => ({ ...old, source: "all" }));
            }
          },
        }
      : undefined;
  const deleteLocal = (id: string) => {
    if (!window.confirm("Delete this local combo and its personal tracking?")) return;
    if (pendingComboLabRecordingRef.current?.comboId === id) {
      updatePendingComboLabRecording(null);
    }
    setWorkspace((old) => {
      const entries = { ...old.entries };
      delete entries[id];
      const recordingLinks = { ...old.recordingLinks };
      delete recordingLinks[id];
      const removedYouTubeVideoIds = { ...old.removedYouTubeVideoIds };
      delete removedYouTubeVideoIds[id];
      const candidateSubmissions = { ...old.candidateSubmissions };
      delete candidateSubmissions[id];
      return {
        ...old,
        localCombos: old.localCombos.filter((item) => item.id !== id),
        entries,
        recordingLinks,
        removedYouTubeVideoIds,
        candidateSubmissions,
      };
    });
    setSelectedId(null);
    setMessage("Local combo deleted.");
  };
  const deleteUnavailable = (id: string) => {
    if (
      !window.confirm(
        "Delete this saved combo and its personal tracking? Linked MP4 files stay in the recording library.",
      )
    )
      return;
    if (pendingComboLabRecordingRef.current?.comboId === id) {
      updatePendingComboLabRecording(null);
    }
    setWorkspace((old) => deleteSavedCatalogCombo(old, id));
    setSelectedId(null);
    setMessage("Saved combo deleted.");
  };
  const removeYouTubeVideo = (comboId: string, videoId: string) => {
    setWorkspace((old) => {
      const removed = old.removedYouTubeVideoIds[comboId] ?? [];
      if (removed.includes(videoId)) return old;
      return {
        ...old,
        removedYouTubeVideoIds: {
          ...old.removedYouTubeVideoIds,
          [comboId]: [...removed, videoId],
        },
      };
    });
    setMessage("YouTube link removed from this combo on this device.");
  };
  const restoreYouTubeVideos = (comboId: string) => {
    setWorkspace((old) => {
      const removedYouTubeVideoIds = { ...old.removedYouTubeVideoIds };
      delete removedYouTubeVideoIds[comboId];
      return { ...old, removedYouTubeVideoIds };
    });
    setMessage("Removed YouTube links restored for this combo.");
  };
  const useInstead = () => {
    if (!detail || !replaceId || !comparison.some((item) => item.id === replaceId)) return;
    setUndo({
      oldId: replaceId,
      nextId: detail.id,
      old: workspace.entries[replaceId],
      next: workspace.entries[detail.id],
    });
    setWorkspace((old) => ({
      ...old,
      entries: replaceComboEntries(old.entries, replaceId, detail.id),
      snapshots: {
        ...old.snapshots,
        ...Object.fromEntries(
          [itemById.get(replaceId), detail]
            .filter((item): item is ComboItem => item?.source === "Catalog")
            .map((item) => [item.id, catalogSnapshot(item)]),
        ),
      },
    }));
    setReplaceId("");
    setMessage("Replacement saved. The previous route is retired.");
  };
  const onPublished = (id: string, revision: number, draft: PublishComboDraft) => {
    const published = publishedComboFromDraft(draft);
    if (published && publishId) {
      const catalogCombo = { ...published, revision };
      const isCatalogRevision = workspace.localCombos.find(
        (combo) => combo.id === publishId,
      )?.originCatalog;
      setWorkspace((old) => replaceLocalComboWithCatalog(old, publishId, catalogCombo));
      setCatalog((old) => ({
        fetchedAt: Date.now(),
        moves: old?.moves ?? [],
        combos: [...(old?.combos ?? []).filter((combo) => combo.id !== id), catalogCombo],
      }));
      setSelectedId(id);
      setPublishId(null);
      setMessage(
        isCatalogRevision
          ? "Published catalog revision. The local draft was removed; catalog tracking and video were kept."
          : "Published combo. The local draft was removed and its saved data was transferred.",
      );
      void refresh();
      return;
    }
    setWorkspace((old) => ({
      ...old,
      localCombos: old.localCombos.map((combo) =>
        combo.id === publishId
          ? {
              ...combo,
              publishedId: id,
              publishedRevision: revision,
              needsCatalogPublication: false,
              ...(published ? { publishedBase: { ...published, revision } } : {}),
              editorName: draft.combo.name ?? "",
              editorDifficulty: draft.combo.difficulty ?? null,
              moveIds: draft.combo.moveIds,
              routingMode: draft.combo.routingMode ?? "autopilot",
              editorNotes: normalizeComboNotes(draft.combo.notes),
              youtubeUrl: draft.combo.youtubeUrl,
            }
          : combo,
      ),
    }));
    setPublishId(null);
    setMessage(
      `Published revision ${revision}, but the app could not match it to a saved local draft. Refresh the catalog before editing it again.`,
    );
    void refresh();
  };
  const deleteCatalogCombo = async (item: ComboItem) => {
    const api = window.electronAPI?.catalogPublisher;
    if (!item.published || !api?.unpublishCombo || catalogDeleteInFlightRef.current) return;
    const revision = item.published.revision;
    if (typeof revision !== "number" || !Number.isSafeInteger(revision) || revision < 1) {
      setCatalogDeleteError("Refresh the catalog before deleting this combo.");
      return;
    }
    catalogDeleteInFlightRef.current = true;
    setCatalogDeleteBusyId(item.id);
    setCatalogDeleteError("");
    try {
      const result = await api.unpublishCombo({
        id: item.id,
        expectedRevision: revision,
      });
      if (result.cancelled) return;
      unpublishedCatalogRevisionsRef.current.set(item.id, result.revision);
      const currentCatalog = catalogRef.current;
      if (currentCatalog) {
        const next = {
          ...currentCatalog,
          fetchedAt: Date.now(),
          combos: currentCatalog.combos.filter((combo) => combo.id !== item.id),
        };
        catalogRef.current = next;
        setCatalog(next);
        void writePublishedCatalogCache(next).catch(() => undefined);
      }
      setWorkspace((old) =>
        old.entries[item.id] || old.recordingLinks[item.id] || old.removedYouTubeVideoIds[item.id]
          ? { ...old, snapshots: { ...old.snapshots, [item.id]: catalogSnapshot(item) } }
          : old,
      );
      setSelectedId(null);
      setMessage("Catalog combo deleted. The public listing may take up to 60 seconds to update.");
    } catch (reason) {
      setCatalogDeleteError(
        reason instanceof Error
          ? reason.message.replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/, "")
          : "Could not delete the catalog combo.",
      );
    } finally {
      catalogDeleteInFlightRef.current = false;
      setCatalogDeleteBusyId(null);
    }
  };
  const mergeLocal = (id: string) => {
    const local = workspace.localCombos.find((combo) => combo.id === id);
    const targetId = local?.publishedId;
    if (!targetId || !itemById.get(targetId)?.published) return;
    if (
      !window.confirm(
        local.originCatalog
          ? `Remove the local revision of ${targetId}? Its own tracking will be discarded; tracking on the catalog combo will stay as it is.`
          : `Move your tracking to published combo ${targetId} and remove the local copy? Any existing tracking on the published combo will be replaced.`,
      )
    )
      return;
    const linkedVideo = workspace.recordingLinks[id];
    const targetVideo = workspace.recordingLinks[targetId];
    if (
      !local.originCatalog &&
      linkedVideo &&
      targetVideo &&
      targetVideo.recordingId !== linkedVideo.recordingId &&
      !window.confirm(
        `The published combo already has a different local video. Replace that link with ${linkedVideo.name || linkedVideo.recordingId}?`,
      )
    )
      return;
    setWorkspace((old) => {
      const entries = { ...old.entries };
      if (entries[id] && !local.originCatalog) entries[targetId] = entries[id];
      delete entries[id];
      const recordingLinks = { ...old.recordingLinks };
      if (linkedVideo && !local.originCatalog) recordingLinks[targetId] = linkedVideo;
      delete recordingLinks[id];
      const candidateSubmissions = { ...old.candidateSubmissions };
      delete candidateSubmissions[id];
      return {
        ...old,
        localCombos: old.localCombos.filter((combo) => combo.id !== id),
        entries,
        recordingLinks,
        candidateSubmissions,
        snapshots: { ...old.snapshots, [targetId]: catalogSnapshot(itemById.get(targetId)!) },
      };
    });
    setSelectedId(targetId);
    setMessage(
      local.originCatalog
        ? "Local revision removed. Catalog tracking was preserved."
        : "Personal tracking moved to the published combo.",
    );
  };
  const saveRecordingLink = (comboId: string, recording: RecordedVideo | null) => {
    setWorkspace((old) => {
      const recordingLinks = { ...old.recordingLinks };
      if (recording) recordingLinks[comboId] = { recordingId: recording.id, name: recording.name };
      else delete recordingLinks[comboId];
      return {
        ...old,
        recordingLinks,
        snapshots:
          recording && itemById.get(comboId)?.source === "Catalog"
            ? { ...old.snapshots, [comboId]: catalogSnapshot(itemById.get(comboId)!) }
            : old.snapshots,
      };
    });
    setRecordingPickerId(null);
  };
  const linkRecording = (comboId: string, recording: RecordedVideo) => {
    const previousLink = workspaceRef.current.recordingLinks[comboId];
    if (previousLink && previousLink.recordingId !== recording.id) {
      setRecordingChangeError("");
      setPendingRecordingChange({ comboId, previousLink, nextRecording: recording });
      setRecordingPickerId(null);
      return;
    }
    saveRecordingLink(comboId, recording);
  };
  const linkCandidateRecording = (candidate: ComboCandidate, recording: RecordedVideo) => {
    setRecordings((old) => [...old.filter((item) => item.id !== recording.id), recording]);
    linkRecording(`candidate:${candidate.id}`, recording);
  };
  const unlinkRecording = (comboId: string) => {
    const previousLink = workspaceRef.current.recordingLinks[comboId];
    if (!previousLink) return;
    setRecordingChangeError("");
    setPendingRecordingChange({ comboId, previousLink, nextRecording: null });
  };
  const sharedRecordingLinkCount = pendingRecordingChange
    ? Object.entries(workspace.recordingLinks).filter(
        ([id, link]) =>
          id !== pendingRecordingChange.comboId &&
          link.recordingId === pendingRecordingChange.previousLink.recordingId,
      ).length
    : 0;
  const previousRecording = pendingRecordingChange
    ? recordingsById.get(pendingRecordingChange.previousLink.recordingId)
    : null;
  const canDeletePreviousMp4 = Boolean(
    previousRecording && isLocalMp4(previousRecording) && sharedRecordingLinkCount === 0,
  );
  const completeRecordingChange = async (deletePreviousMp4: boolean) => {
    const change = pendingRecordingChange;
    if (!change || recordingChangeBusy) return;
    if (
      workspaceRef.current.recordingLinks[change.comboId]?.recordingId !==
      change.previousLink.recordingId
    ) {
      setRecordingChangeError("The recording link changed. Close this prompt and try again.");
      return;
    }
    if (deletePreviousMp4 && !canDeletePreviousMp4) return;
    if (
      deletePreviousMp4 &&
      Object.entries(workspaceRef.current.recordingLinks).some(
        ([id, link]) =>
          id !== change.comboId && link.recordingId === change.previousLink.recordingId,
      )
    ) {
      setRecordingChangeError("Another combo now links to this MP4. Keep it or try again later.");
      return;
    }
    setRecordingChangeBusy(true);
    setRecordingChangeError("");
    try {
      if (deletePreviousMp4) {
        const api = window.electronAPI?.recordings;
        if (!api) throw new Error("Deleting the MP4 requires the desktop app.");
        await api.deleteRecording({ recordingId: change.previousLink.recordingId });
        setRecordings((old) =>
          old.filter((recording) => recording.id !== change.previousLink.recordingId),
        );
        try {
          forgetPendingYouTubeUpload(change.previousLink.recordingId);
        } catch {
          // The recording itself has already been deleted.
        }
      }
      saveRecordingLink(change.comboId, change.nextRecording);
      setPendingRecordingChange(null);
      setMessage(
        change.nextRecording
          ? deletePreviousMp4
            ? "Recording link replaced. The previous MP4 was deleted from the library."
            : "Recording link replaced. The previous MP4 remains in the library."
          : deletePreviousMp4
            ? "Recording link removed. The MP4 was deleted from the library."
            : "Recording link removed. The MP4 remains in the library.",
      );
      if (deletePreviousMp4) await refreshRecordings();
    } catch (reason) {
      setRecordingChangeError(
        reason instanceof Error ? reason.message : "Could not change the recording link.",
      );
    } finally {
      setRecordingChangeBusy(false);
    }
  };
  const ownComboRecordingActive = Boolean(
    pendingComboRecording &&
    obsState.recording.active &&
    obsState.recording.sessionId === pendingComboRecording.sessionId,
  );
  const comboLabRecordingActive = Boolean(
    obsState.recording.active && obsState.recording.purpose === "combo",
  );
  const recordingDisabledReason = !window.electronAPI?.obs
    ? "Recording requires the desktop app."
    : pendingComboRecording
      ? "Finish or clear the pending combo recording first."
      : pendingComboLabRecording
        ? "Wait for the previous combo recording to finish linking first."
        : obsState.status !== "connected"
          ? "Connect OBS first."
          : !obsSettings.recordDirectory.trim()
            ? "Configure the OBS recording folder first."
            : obsState.recording.active || obsState.automation.enabled
              ? "Stop active and automatic recording first."
              : moveCapture.armed
                ? "Disarm the move take first."
                : obsBusy || comboRecordingBusy
                  ? "OBS is busy."
                  : "";
  const startComboRecording = async (item: ComboItem) => {
    if (recordingDisabledReason || !window.electronAPI?.obs) return;
    setComboRecordingBusy(true);
    setComboRecordingStatus(null);
    try {
      const started = await window.electronAPI.obs.startManualRecording({
        setup: {
          profileName: obsSettings.profileName,
          recordDirectory: obsSettings.recordDirectory,
        },
        fileNameBase: formatComboRecordingBaseName({
          character: displayName(item.characterId),
          support: displayName(item.supportId),
          starter: item.starter,
          screenPosition: item.screenPosition,
          damage: item.damage,
        }),
      });
      updatePendingComboRecording({ comboId: item.id, sessionId: started.sessionId });
      void refreshRecordings();
    } catch (reason) {
      setComboRecordingStatus({
        severity: "error",
        message: reason instanceof Error ? reason.message : String(reason),
      });
    } finally {
      setComboRecordingBusy(false);
    }
  };
  const stopComboRecording = async () => {
    if (!ownComboRecordingActive || !window.electronAPI?.obs) return;
    setComboRecordingBusy(true);
    setComboRecordingStatus(null);
    try {
      const result = await window.electronAPI.obs.stopRecording();
      if (!result.outputPath) {
        setComboRecordingStatus({
          severity: "error",
          message:
            "OBS stopped without a saved video. Find the finished recording again or clear the pending link.",
        });
      }
      await refreshRecordings();
    } catch (reason) {
      setComboRecordingStatus({
        severity: "error",
        message: reason instanceof Error ? reason.message : String(reason),
      });
    } finally {
      setComboRecordingBusy(false);
    }
  };
  const toggleComboLabRecording = async () => {
    const api = window.electronAPI?.obs;
    if (!api || comboLabBusy || (!comboLabRecordingActive && recordingDisabledReason)) return;
    setComboLabBusy(true);
    setComboLabStatus(null);
    try {
      if (comboLabRecordingActive) {
        const result = await api.stopRecording();
        if (!result.outputPath) {
          setComboLabStatus({ severity: "error", message: "OBS stopped without a saved MP4." });
        }
        await refreshRecordings();
      } else {
        if (!character || !support) {
          throw new Error("Select a character and support before recording a combo.");
        }
        const started = await api.startComboRecording({
          setup: {
            profileName: obsSettings.profileName,
            recordDirectory: obsSettings.recordDirectory,
          },
        });
        const id = `local-${crypto.randomUUID()}`;
        const combo: LocalCombo = {
          ...blankLocal(character, support, ""),
          id,
          starter: "Pending input",
          name: "",
          route: "",
          screenPosition: "",
          recordingDraft: true,
          routeSource: "capture",
          inputFacing: "right",
        };
        const nextWorkspace: ComboWorkspaceData = {
          ...workspaceRef.current,
          localCombos: [...workspaceRef.current.localCombos, combo],
          entries: {
            ...workspaceRef.current.entries,
            [id]: { ...emptyPersonalEntry(), status: "Saved for later" },
          },
          characterId: character,
          supportId: support,
          starter: "Pending input",
        };
        try {
          writeComboWorkspace(nextWorkspace);
        } catch {
          await api.stopRecording().catch(() => undefined);
          throw new Error("Could not save the new combo entry. The recording was stopped.");
        }
        workspaceRef.current = nextWorkspace;
        setWorkspace(nextWorkspace);
        setSelectedId(id);
        setTab("gameplan");
        setStatusFilter("gameplan");
        setCandidateOnly(false);
        setTagFilter("all");
        updatePendingComboLabRecording({ comboId: id, sessionId: started.sessionId });
        setComboLabStatus({
          severity: "success",
          message: `Recording a combo for ${displayName(character)} with ${displayName(support)}. Its route will appear when the MP4 is saved.`,
        });
      }
    } catch (reason) {
      setComboLabStatus({
        severity: "error",
        message: reason instanceof Error ? reason.message : String(reason),
      });
    } finally {
      setComboLabBusy(false);
    }
  };
  const submitCandidate = async (item: ComboItem) => {
    const api = window.electronAPI?.comboCandidates;
    if (!api || candidateAccessDenied) return;
    setCandidateError("");
    const recording = candidateUploadRecording(item.id);
    const fieldError =
      submissionRouteError(item.route) ??
      submissionDamageError(item.damage) ??
      (isComboScreenPosition(item.screenPosition) ? null : "Choose a screen position.");
    if (fieldError || !recording) {
      if (item.local) openLocalEdit(item.local, true, item.id);
      else if (
        item.published &&
        (fieldError || savedRevisionFor(item.id) || item.published.revision)
      ) {
        openRevisionDraft(item, true, item.id);
      } else if (fieldError) setCandidateError(fieldError);
      else {
        setRecordingPickerId(item.id);
        void refreshRecordings();
      }
      return;
    }
    if (candidateSubmitting) {
      setCandidateError("A candidate submission is already in progress.");
      return;
    }
    if (
      !window.confirm(
        `Submit ${item.route} and ${recording.name} for editor review? The MP4, catalog-facing combo details, and processed controller inputs when available will be uploaded.`,
      )
    )
      return;
    setCandidateSubmitting(true);
    setCandidateProgress(0);
    try {
      const submissionCombo = candidateComboFromItem(item);
      const previousSubmission = workspace.candidateSubmissions[item.id];
      const originCandidateId =
        item.local?.candidateOriginId ??
        previousSubmission?.originCandidateId ??
        previousSubmission?.id;
      const result = await api.submit({
        recordingId: recording.id,
        combo: submissionCombo,
        inputFacing: item.local?.inputFacing ?? "right",
        ...(originCandidateId ? { originCandidateId } : {}),
      });
      setWorkspace((old) => ({
        ...old,
        candidateSubmissions: {
          ...old.candidateSubmissions,
          [item.id]: {
            id: result.id,
            originCandidateId: originCandidateId ?? result.id,
            submittedAt: new Date().toISOString(),
            draftSignature: JSON.stringify(submissionCombo),
          },
        },
      }));
      setMessage(
        `Candidate ${result.id} submitted with its MP4${result.processedInputIncluded ? " and processed inputs" : ""} for review.`,
      );
      if (candidatesLoaded) void refreshCandidates();
    } catch (reason) {
      const error = reason instanceof Error ? reason.message : "Could not submit candidate.";
      const denied = error.includes("Combo upload permission required.");
      if (denied) setCandidateAccessDenied(true);
      else setCandidateError(error);
    } finally {
      setCandidateSubmitting(false);
      setCandidateProgress(null);
    }
  };
  const requestCandidateUploadAccess = async () => {
    const api = window.electronAPI?.comboCandidates;
    if (!api) return;
    setCandidateRequestingAccess(true);
    setCandidateError("");
    try {
      const result = await api.requestUploadAccess();
      setMessage(
        result.sent
          ? "Upload access request sent. Try submitting again after the owner grants access."
          : "Your upload access request was already sent. Try submitting again after the owner grants access.",
      );
    } catch (reason) {
      setCandidateError(
        reason instanceof Error ? reason.message : "Could not request upload access.",
      );
    } finally {
      setCandidateRequestingAccess(false);
      void refreshCandidateUploadAccess();
    }
  };
  const visibleRawColumns = readOnly ? browserRawColumns : rawColumns;
  const recordComboButton = !readOnly && window.electronAPI?.obs && (
    <Tooltip
      title={
        comboLabRecordingActive
          ? "Stop this lab recording and save its input timeline. F9 also stops it."
          : recordingDisabledReason ||
            "Record controller inputs for the selected character and support. The route appears when the MP4 is saved."
      }
    >
      <span data-guide-anchor="combo-record">
        <ComboRecordButton
          recording={comboLabRecordingActive}
          onClick={() => void toggleComboLabRecording()}
          disabled={
            comboLabBusy ||
            obsBusy ||
            (!comboLabRecordingActive && Boolean(recordingDisabledReason))
          }
        />
      </span>
    </Tooltip>
  );
  const controllerBindingsButton = !readOnly && window.electronAPI?.obs && (
    <Button
      size="small"
      variant="outlined"
      disabled={!controllerBindings || comboLabRecordingActive}
      onClick={() => setControllerBindingsOpen(true)}
    >
      Controller bindings
    </Button>
  );

  return (
    <Stack spacing={2} sx={{ pb: 5, textAlign: "left" }}>
      {controllerBindings && (
        <ControllerBindingsDialog
          open={controllerBindingsOpen}
          bindings={controllerBindings}
          busy={controllerBindingsBusy}
          onClose={() => setControllerBindingsOpen(false)}
          onSave={async (bindings) => {
            setControllerBindingsBusy(true);
            try {
              const saved = await window.electronAPI!.obs.setComboInputBindings(bindings);
              setControllerBindings(saved);
              setControllerBindingsOpen(false);
              setControllerBindingsError("");
            } finally {
              setControllerBindingsBusy(false);
            }
          }}
        />
      )}
      {controllerBindingsError && <Alert severity="error">{controllerBindingsError}</Alert>}
      <CharacterTabActions>
        {!readOnly && (
          <Button size="small" onClick={() => void recheckRoutes()} disabled={routeAuditChecking}>
            {routeAuditChecking ? "Checking routes…" : "Recheck route formats"}
          </Button>
        )}
        {!readOnly && window.electronAPI?.comboCandidates && (
          <Button
            size="small"
            color="secondary"
            data-guide-anchor="combo-upstream-candidates"
            onClick={enableCandidates}
            disabled={candidatesLoading}
          >
            {candidatesLoading
              ? "Loading candidates…"
              : candidatesLoaded
                ? "Refresh candidates"
                : "Upstream candidates"}
          </Button>
        )}
        <Button size="small" onClick={() => void refresh()} disabled={refreshing}>
          {refreshing ? "Refreshing…" : "Refresh"}
        </Button>
      </CharacterTabActions>
      {comboLabRecordingActive && (
        <Alert severity="info">
          Recording controller inputs for {displayName(character)} with {displayName(support)}. Stop
          here, with the header control, or with F9. The saved MP4 will fill the linked combo route.
          You can trim the recording afterward to use a shorter range.
        </Alert>
      )}
      {pendingComboLabRecording && !comboLabRecordingActive && (
        <Alert severity="info">
          Waiting for the finished MP4 to link to your recorded combo. If OBS did not save it, you
          can clear this pending link and attach a recording manually.
          <Button size="small" onClick={() => updatePendingComboLabRecording(null)}>
            Clear pending link
          </Button>
        </Alert>
      )}
      {comboLabStatus && (
        <Alert severity={comboLabStatus.severity} onClose={() => setComboLabStatus(null)}>
          {comboLabStatus.message}
        </Alert>
      )}
      {readOnly && tab === "gameplan" && (
        <Typography variant="body2" color="text.secondary">
          Browse published combos by character, support, and starter.
        </Typography>
      )}
      {storageError && <Alert severity="warning">{storageError}</Alert>}
      {pendingComboRecording && (
        <Paper variant="outlined" sx={{ p: 1.5 }}>
          <Stack spacing={1} sx={{ alignItems: "flex-start" }}>
            <Typography variant="body2">
              Recording for{" "}
              {itemById.get(pendingComboRecording.comboId)?.route ?? pendingComboRecording.comboId}
            </Typography>
            {ownComboRecordingActive ? (
              <>
                <Button
                  size="small"
                  variant="outlined"
                  color="error"
                  onClick={() => void stopComboRecording()}
                  disabled={comboRecordingBusy || obsBusy}
                >
                  Stop combo recording
                </Button>
                <Typography variant="caption" color="text.secondary">
                  Stop here, with F9, or in OBS. The saved MP4 will link automatically.
                </Typography>
              </>
            ) : (
              <Stack direction="row" spacing={1}>
                <Button
                  size="small"
                  onClick={() => void refreshRecordings()}
                  disabled={comboRecordingBusy}
                >
                  Find finished recording
                </Button>
                <Button
                  size="small"
                  onClick={() => {
                    updatePendingComboRecording(null);
                    setComboRecordingStatus(null);
                  }}
                  disabled={comboRecordingBusy}
                >
                  Forget pending link
                </Button>
              </Stack>
            )}
          </Stack>
        </Paper>
      )}
      {comboRecordingStatus && (
        <Alert
          severity={comboRecordingStatus.severity}
          onClose={() => setComboRecordingStatus(null)}
        >
          {comboRecordingStatus.message}
        </Alert>
      )}
      {candidateAccessDenied && (
        <Alert
          severity="info"
          action={
            <Stack direction="row" spacing={1}>
              <Button
                color="inherit"
                size="small"
                disabled={candidateRequestingAccess}
                onClick={requestCandidateUploadAccess}
              >
                {candidateRequestingAccess ? "Sending…" : "Request upload access"}
              </Button>
              <Button
                color="inherit"
                size="small"
                onClick={() => void refreshCandidateUploadAccess()}
              >
                Check access again
              </Button>
            </Stack>
          }
        >
          Your signed-in account needs combo upload access.
        </Alert>
      )}
      {candidateError && (
        <Alert severity="error" onClose={() => setCandidateError("")}>
          {candidateError}
        </Alert>
      )}
      {candidateSaving && (
        <Alert severity="info">Saving candidate MP4s to the recording library…</Alert>
      )}
      {candidateDownloadError && <Alert severity="error">{candidateDownloadError}</Alert>}
      {selectedPublicationConflict && (
        <Alert
          severity="info"
          action={
            <Button
              size="small"
              color="secondary"
              onClick={() => {
                const { localId, published } = selectedPublicationConflict;
                setWorkspace((old) => ({
                  ...replaceLocalComboWithCatalog(old, localId, published),
                  characterId: published.characterId,
                  supportId: published.supportId,
                  starter: comboStarter(published.route, published.starterOverride),
                }));
                setSelectedId(published.id);
                setMessage("Published candidate replaced your edited local draft.");
              }}
            >
              Use published combo
            </Button>
          }
        >
          This draft changed after candidate submission. Review it before replacing it with the
          published combo.
        </Alert>
      )}
      {candidatesLoaded && upstreamCandidates.length === 0 && raw.source === "Candidate" && (
        <Alert severity="info">No upstream candidates found.</Alert>
      )}
      {catalogError && (
        <Alert severity={catalog ? "warning" : "error"}>
          {catalogError}
          {catalog ? " Showing saved catalog data." : ""}
        </Alert>
      )}
      {catalogDeleteError && (
        <Alert severity="error" onClose={() => setCatalogDeleteError("")}>
          {catalogDeleteError}
        </Alert>
      )}
      {readOnly && catalog && catalog.combos.length === 0 && (
        <Alert severity="info">No published combos are available yet.</Alert>
      )}
      {message && (
        <Alert severity="info" onClose={() => setMessage("")}>
          {message}
          {undo && (
            <Button
              size="small"
              onClick={() => {
                setWorkspace((old) => {
                  const entries = { ...old.entries };
                  if (undo.old) entries[undo.oldId] = undo.old;
                  else delete entries[undo.oldId];
                  if (undo.next) entries[undo.nextId] = undo.next;
                  else delete entries[undo.nextId];
                  return { ...old, entries };
                });
                setUndo(null);
                setMessage("Replacement undone.");
              }}
            >
              Undo replacement
            </Button>
          )}
        </Alert>
      )}
      {!catalog && refreshing && <CircularProgress size={26} />}
      {tab === "gameplan" ? (
        <>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", gap: 2 }}>
              <Paper
                variant="outlined"
                data-guide-anchor="combo-starters"
                sx={{ flex: "1 1 380px", minWidth: 0, p: 1.5 }}
              >
                {starters.length ? (
                  <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", gap: 2 }}>
                    {comboStarterGroups.map(({ id, label }) => {
                      const options = starters.filter((value) => comboStarterGroup(value) === id);
                      return options.length ? (
                        <Box key={id} sx={{ minWidth: 0, maxWidth: "100%" }}>
                          <Typography variant="caption" color="text.secondary">
                            {label}
                          </Typography>
                          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mt: 0.5 }}>
                            {options.map((value) => (
                              <Box
                                key={value}
                                sx={{
                                  display: "flex",
                                  flexDirection: "column",
                                  alignItems: "center",
                                }}
                              >
                                <Button
                                  size="small"
                                  variant={starter === value ? "contained" : "outlined"}
                                  onClick={() => {
                                    setWorkspace((old) => ({
                                      ...old,
                                      characterId: character,
                                      supportId: support,
                                      starter: value,
                                    }));
                                    setSelectedId(null);
                                  }}
                                >
                                  {value}
                                </Button>
                                <ComboSourceCounts
                                  local={countLocalCombos(
                                    workspace.localCombos,
                                    character,
                                    support,
                                    value,
                                  )}
                                  candidates={
                                    candidatesLoaded
                                      ? countCandidates(
                                          upstreamCandidates,
                                          character,
                                          support,
                                          value,
                                        )
                                      : 0
                                  }
                                />
                              </Box>
                            ))}
                          </Box>
                        </Box>
                      ) : null;
                    })}
                  </Box>
                ) : (
                  <Typography color="text.secondary">
                    {readOnly
                      ? "No published combos for this pairing yet. Choose another character or support."
                      : "No starters for this pairing yet. Add a local combo to begin."}
                  </Typography>
                )}
              </Paper>
            </Box>
          </Paper>
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", xl: "minmax(0, 1fr) minmax(330px, .725fr)" },
              gap: 2,
              alignItems: "start",
            }}
          >
            <Paper variant="outlined" sx={{ p: 2, minWidth: 0 }}>
              <Stack spacing={2}>
                <Stack
                  direction="row"
                  sx={{
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 1,
                    flexWrap: "wrap",
                  }}
                >
                  <Typography variant="h6">
                    {starter ? (
                      <>
                        <Box component="span" sx={{ color: "primary.main" }}>
                          {starter}
                        </Box>{" "}
                        starter combos
                      </>
                    ) : (
                      "Starter combos"
                    )}
                  </Typography>
                  <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                    {recordComboButton}
                    {controllerBindingsButton}
                  </Box>
                </Stack>
                {!readOnly && (
                  <Stack direction="row" spacing={0.5} sx={{ flexWrap: "wrap" }}>
                    {[
                      ["gameplan", "Gameplan"],
                      ["all", "All saved"],
                      ...comboStatuses.map((status): [string, string] => [status, status]),
                    ].map(([value, label]) => (
                      <Chip
                        key={value}
                        label={label}
                        clickable
                        color={statusFilter === value ? "primary" : "default"}
                        onClick={() => setStatusFilter(value)}
                      />
                    ))}
                    {window.electronAPI?.comboCandidates && (
                      <Chip
                        label="Candidate"
                        clickable
                        title="Show upstream candidates with the selected personal status"
                        color="secondary"
                        variant={candidateOnly ? "filled" : "outlined"}
                        onClick={() => {
                          const next = !candidateOnly;
                          setCandidateOnly(next);
                          if (next && !candidatesLoaded && !candidatesLoading) enableCandidates();
                        }}
                      />
                    )}
                  </Stack>
                )}
                {!readOnly && gameplanTags.length > 0 && (
                  <Stack
                    direction="row"
                    spacing={0.5}
                    sx={{ flexWrap: "wrap", alignItems: "center" }}
                  >
                    <Typography variant="caption" color="text.secondary">
                      Tags
                    </Typography>
                    <Chip
                      size="small"
                      clickable
                      label="All"
                      color={effectiveTagFilter === "all" ? "primary" : "default"}
                      onClick={() => setTagFilter("all")}
                    />
                    {gameplanTags.map((tag) => (
                      <Chip
                        key={tag}
                        size="small"
                        clickable
                        label={`#${tag}`}
                        color={effectiveTagFilter === tag ? "primary" : "default"}
                        onClick={() => setTagFilter(tag)}
                      />
                    ))}
                  </Stack>
                )}
                {candidateOnly && candidatesLoading && (
                  <Alert severity="info">Loading upstream candidates…</Alert>
                )}
                {hiddenCandidateCount > 0 && !candidatesLoading && (
                  <Alert
                    severity="info"
                    action={
                      <Button
                        size="small"
                        color="secondary"
                        onClick={() => {
                          setCandidateOnly(true);
                          setStatusFilter("all");
                          setTagFilter("all");
                        }}
                      >
                        Show {hiddenCandidateCount === 1 ? "candidate" : "candidates"}
                      </Button>
                    }
                  >
                    {hiddenCandidateCount}{" "}
                    {hiddenCandidateCount === 1 ? "candidate is" : "candidates are"} hidden by the
                    current view.
                  </Alert>
                )}
                {visibleGameplan.length === 0 &&
                  hiddenCandidateCount === 0 &&
                  !candidatesLoading && (
                    <Alert
                      severity="info"
                      action={
                        candidateOnly && scopedForView.length > 0 ? (
                          <Button
                            size="small"
                            onClick={() => {
                              setStatusFilter("all");
                              setTagFilter("all");
                            }}
                          >
                            Show all statuses
                          </Button>
                        ) : undefined
                      }
                    >
                      {candidateOnly
                        ? scopedForView.length > 0
                          ? "Candidates for this starter are hidden by the current status or tag filter."
                          : "No active upstream candidates for this starter and pairing."
                        : scoped.length > 0
                          ? "No routes match the current status or tag filter."
                          : readOnly
                            ? "No published routes for this starter yet."
                            : "No routes for this starter yet. Add a local combo or choose another starter."}
                    </Alert>
                  )}
                {starter && (
                  <Box
                    sx={{
                      display: "grid",
                      gridTemplateColumns: { xs: "1fr", lg: "repeat(3, minmax(0, 1fr))" },
                      gap: 1.5,
                    }}
                  >
                    {[
                      ...positionGroups,
                      ...(otherPositionCombos.length || otherPositionNewCombos.length
                        ? [
                            {
                              label: "Other positions",
                              combos: otherPositionCombos,
                              newCombos: otherPositionNewCombos,
                            },
                          ]
                        : []),
                    ].map(({ label, combos, newCombos: newPositionCombos }) => (
                      <Box
                        key={label}
                        sx={{
                          minWidth: 0,
                          gridColumn: label === "Other positions" ? { lg: "1 / -1" } : undefined,
                        }}
                      >
                        <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>
                          {label}{" "}
                          <Typography component="span" color="text.secondary">
                            ({combos.length + newPositionCombos.length})
                          </Typography>
                        </Typography>
                        <Stack spacing={1}>
                          {combos.length === 0 && newPositionCombos.length === 0 && (
                            <Paper variant="outlined" sx={{ p: 1.5, color: "text.secondary" }}>
                              {readOnly ? "No published combos here." : "No saved combos here."}
                            </Paper>
                          )}
                          {combos.map((item) => {
                            const personal = entry(item.id);
                            return (
                              <Card
                                key={item.id}
                                variant="outlined"
                                onClick={() => setSelectedId(item.id)}
                                sx={{
                                  cursor: "pointer",
                                  borderColor:
                                    scopeSelected?.id === item.id
                                      ? item.candidate || item.published
                                        ? "secondary.main"
                                        : "info.main"
                                      : undefined,
                                  p: 1.5,
                                }}
                              >
                                <Box
                                  sx={{
                                    display: "grid",
                                    gridTemplateColumns: "minmax(0, 1fr) auto",
                                    gridTemplateAreas: '"heading rail" "route rail" "details rail"',
                                    gridTemplateRows: "auto minmax(0, 1fr) auto",
                                    columnGap: 1,
                                    rowGap: 1,
                                    minHeight: 140,
                                  }}
                                >
                                  <Box
                                    sx={{
                                      gridArea: "heading",
                                      minWidth: 0,
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "space-between",
                                      flexWrap: "wrap",
                                      gap: 1,
                                      pb: 1,
                                      borderBottom: 1,
                                      borderColor: "divider",
                                    }}
                                  >
                                    <Box sx={{ minWidth: 0, flex: "1 1 88px" }}>
                                      {comboDisplayName(item, personal) && (
                                        <Typography sx={{ fontWeight: 700 }}>
                                          {comboDisplayName(item, personal)}
                                        </Typography>
                                      )}
                                      {(label === "Other positions" || personal.condition) && (
                                        <Typography variant="body2" color="text.secondary">
                                          {label === "Other positions"
                                            ? item.screenPosition || "Position unknown"
                                            : personal.condition}
                                          {label === "Other positions" && personal.condition
                                            ? ` · ${personal.condition}`
                                            : ""}
                                        </Typography>
                                      )}
                                    </Box>
                                    <ComboCharacterPortraits
                                      value={item.characterCompatibility}
                                      getScopePortrait={getScopePortrait}
                                    />
                                  </Box>
                                  <Box
                                    sx={{
                                      gridArea: "rail",
                                      borderLeft: 1,
                                      borderColor: "divider",
                                      pl: 1,
                                      display: "flex",
                                      flexDirection: "column",
                                      alignItems: "flex-end",
                                      justifyContent: "space-between",
                                      gap: 1,
                                    }}
                                  >
                                    <Box sx={{ textAlign: "right" }}>
                                      <Typography variant="h5" sx={{ fontWeight: 800 }}>
                                        {item.damage || "—"}
                                      </Typography>
                                      <Typography variant="caption">damage</Typography>
                                    </Box>
                                    <Box
                                      sx={{
                                        display: "flex",
                                        flexDirection: "column",
                                        alignItems: "flex-end",
                                        gap: 0.5,
                                      }}
                                    >
                                      <ComboPipIcons pips={item.pips} />
                                      <ComboFlowMeter flow={item.flow} />
                                    </Box>
                                  </Box>
                                  <Box sx={{ gridArea: "route", minWidth: 0 }}>
                                    <Typography
                                      variant="body2"
                                      sx={{ fontFamily: "monospace", overflowWrap: "anywhere" }}
                                    >
                                      {item.route ||
                                        (item.local?.recordingDraft
                                          ? "Waiting for saved recording inputs to suggest a route"
                                          : "")}
                                    </Typography>
                                  </Box>
                                  <Stack
                                    direction="row"
                                    spacing={0.5}
                                    sx={{
                                      gridArea: "details",
                                      minWidth: 0,
                                      flexWrap: "wrap",
                                      alignItems: "end",
                                    }}
                                  >
                                    {!readOnly && <Chip size="small" label={personal.status} />}
                                    <Chip
                                      size="small"
                                      label={`Difficulty ${effectiveDifficulty(item, personal) ?? "—"}`}
                                      variant="outlined"
                                    />
                                    {item.counterhit === "yes" && (
                                      <Chip
                                        size="small"
                                        label="CH only"
                                        color="warning"
                                        title="Requires a counterhit"
                                      />
                                    )}
                                    {item.candidate && (
                                      <Chip size="small" label="Candidate" color="secondary" />
                                    )}
                                    {item.local && (
                                      <Chip
                                        size="small"
                                        label={
                                          item.local.originCatalog ? "Local revision" : "Local"
                                        }
                                        color="info"
                                      />
                                    )}
                                    {item.published && locallyEditedCatalogIds.has(item.id) && (
                                      <Chip size="small" label="Local edits" color="info" />
                                    )}
                                    {noInputRecordingFor(item.id) && (
                                      <Chip
                                        size="small"
                                        label="No input recording"
                                        color="warning"
                                      />
                                    )}
                                    {gapFor(item.id) && (
                                      <Chip
                                        size="small"
                                        label={gapFor(item.id)}
                                        color="warning"
                                        variant="outlined"
                                      />
                                    )}
                                  </Stack>
                                </Box>
                              </Card>
                            );
                          })}
                          {newPositionCombos.length > 0 && (
                            <Typography variant="subtitle2" sx={{ pt: 1, fontWeight: 700 }}>
                              New combos ({newPositionCombos.length})
                            </Typography>
                          )}
                          {newPositionCombos.map((item) => (
                            <Card
                              key={item.id}
                              variant="outlined"
                              onClick={() => setSelectedId(item.id)}
                              sx={{
                                cursor: "pointer",
                                p: 1.5,
                                borderColor:
                                  scopeSelected?.id === item.id ? "info.main" : undefined,
                              }}
                            >
                              <Box
                                sx={{
                                  display: "grid",
                                  gridTemplateColumns: "minmax(0, 1fr) auto",
                                  gridTemplateAreas: '"heading rail" "route rail" "details rail"',
                                  gridTemplateRows: "auto minmax(0, 1fr) auto",
                                  columnGap: 1,
                                  rowGap: 1,
                                  minHeight: 140,
                                }}
                              >
                                <Box
                                  sx={{
                                    gridArea: "heading",
                                    minWidth: 0,
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "space-between",
                                    flexWrap: "wrap",
                                    gap: 1,
                                    pb: 1,
                                    borderBottom: 1,
                                    borderColor: "divider",
                                  }}
                                >
                                  <Box sx={{ minWidth: 0, flex: "1 1 88px" }}>
                                    {comboDisplayName(item, entry(item.id)) && (
                                      <Typography sx={{ fontWeight: 700 }}>
                                        {comboDisplayName(item, entry(item.id))}
                                      </Typography>
                                    )}
                                    <Typography variant="body2" color="text.secondary">
                                      {item.screenPosition || "Position unknown"}
                                    </Typography>
                                  </Box>
                                  <ComboCharacterPortraits
                                    value={item.characterCompatibility}
                                    getScopePortrait={getScopePortrait}
                                  />
                                </Box>
                                <Box
                                  sx={{
                                    gridArea: "rail",
                                    borderLeft: 1,
                                    borderColor: "divider",
                                    pl: 1,
                                    display: "flex",
                                    flexDirection: "column",
                                    alignItems: "flex-end",
                                    justifyContent: "space-between",
                                    gap: 1,
                                  }}
                                >
                                  <Box sx={{ textAlign: "right" }}>
                                    <Typography variant="h5" sx={{ fontWeight: 800 }}>
                                      {item.damage || "—"}
                                    </Typography>
                                    <Typography variant="caption">damage</Typography>
                                  </Box>
                                  <Box
                                    sx={{
                                      display: "flex",
                                      flexDirection: "column",
                                      alignItems: "flex-end",
                                      gap: 0.5,
                                    }}
                                  >
                                    <ComboPipIcons pips={item.pips} />
                                    <ComboFlowMeter flow={item.flow} />
                                  </Box>
                                </Box>
                                <Box sx={{ gridArea: "route", minWidth: 0 }}>
                                  <Typography
                                    variant="body2"
                                    sx={{ fontFamily: "monospace", overflowWrap: "anywhere" }}
                                  >
                                    {item.route ||
                                      (item.local?.recordingDraft
                                        ? "Waiting for saved recording inputs to suggest a route"
                                        : "")}
                                  </Typography>
                                </Box>
                                <Stack
                                  direction="row"
                                  spacing={0.5}
                                  sx={{
                                    gridArea: "details",
                                    minWidth: 0,
                                    flexWrap: "wrap",
                                    alignItems: "end",
                                  }}
                                >
                                  <Chip
                                    size="small"
                                    variant="outlined"
                                    label={`Difficulty ${effectiveDifficulty(item, entry(item.id)) ?? "—"}`}
                                  />
                                  {item.counterhit === "yes" && (
                                    <Chip
                                      size="small"
                                      label="CH only"
                                      color="warning"
                                      title="Requires a counterhit"
                                    />
                                  )}
                                  {item.candidate && (
                                    <Chip size="small" label="Candidate" color="secondary" />
                                  )}
                                  {item.local && (
                                    <Chip
                                      size="small"
                                      label={item.local.originCatalog ? "Local revision" : "Local"}
                                      color="info"
                                    />
                                  )}
                                  {item.published && locallyEditedCatalogIds.has(item.id) && (
                                    <Chip size="small" label="Local edits" color="info" />
                                  )}
                                  {noInputRecordingFor(item.id) && (
                                    <Chip size="small" label="No input recording" color="warning" />
                                  )}
                                  {gapFor(item.id) && (
                                    <Chip
                                      size="small"
                                      label={gapFor(item.id)}
                                      color="warning"
                                      variant="outlined"
                                    />
                                  )}
                                </Stack>
                              </Box>
                            </Card>
                          ))}
                        </Stack>
                      </Box>
                    ))}
                  </Box>
                )}
              </Stack>
            </Paper>
            <ComboDetail
              active={active}
              readOnly={readOnly}
              getScopePortrait={getScopePortrait}
              compatibilityEdit={compatibilityEdit}
              item={scopeSelected}
              hasLocalEdits={Boolean(
                scopeSelected?.published && locallyEditedCatalogIds.has(scopeSelected.id),
              )}
              mediaGap={scopeSelected ? gapFor(scopeSelected.id) : null}
              recordingLink={scopeSelected ? workspace.recordingLinks[scopeSelected.id] : undefined}
              linkedYouTubeUrl={scopeSelected ? linkedYouTubeUrlFor(scopeSelected.id) : ""}
              removedYouTubeVideoIds={
                workspace.removedYouTubeVideoIds[scopeSelected?.id ?? ""] ?? []
              }
              onRemoveYouTubeVideo={(videoId) =>
                scopeSelected && removeYouTubeVideo(scopeSelected.id, videoId)
              }
              onRestoreYouTubeVideos={() => scopeSelected && restoreYouTubeVideos(scopeSelected.id)}
              linkedRecording={
                recordingsById.get(
                  workspace.recordingLinks[scopeSelected?.id ?? ""]?.recordingId ?? "",
                ) ?? null
              }
              onInputsUpdated={refreshRecordings}
              onRenderedRecording={async (rendered) => {
                if (!scopeSelected) return;
                saveRecordingLink(scopeSelected.id, rendered);
                await refreshRecordings();
              }}
              recordingApiAvailable={Boolean(window.electronAPI?.recordings)}
              recordingDisabledReason={recordingDisabledReason}
              onRecord={() => scopeSelected && void startComboRecording(scopeSelected)}
              recordingsLoaded={recordingsLoaded}
              recordingsError={recordingsError}
              onChooseRecording={() => {
                if (!scopeSelected) return;
                setRecordingPickerId(scopeSelected.id);
                void refreshRecordings();
              }}
              onUnlinkRecording={() => scopeSelected && unlinkRecording(scopeSelected.id)}
              candidateSubmission={
                scopeSelected ? workspace.candidateSubmissions[scopeSelected.id] : undefined
              }
              candidateAccessDenied={candidateAccessDenied}
              candidateSubmitting={candidateSubmitting}
              candidateProgress={candidateProgress}
              onSubmitCandidate={() => scopeSelected && void submitCandidate(scopeSelected)}
              onCandidateChanged={onCandidateChanged}
              candidateRecording={
                scopeSelected?.candidate
                  ? savedCandidateRecording(
                      scopeSelected.candidate,
                      recordings,
                      workspace.recordingLinks,
                    )
                  : null
              }
              onCandidateRecordingSaved={linkCandidateRecording}
              personal={scopeSelected ? entry(scopeSelected.id) : emptyPersonalEntry()}
              updateEntry={updateEntry}
              tagInput={tagInput}
              setTagInput={setTagInput}
              onEdit={() => scopeSelected?.local && openLocalEdit(scopeSelected.local)}
              onStagePublished={() => scopeSelected && openRevisionDraft(scopeSelected)}
              onDelete={() => scopeSelected && deleteLocal(scopeSelected.id)}
              onDeleteUnavailable={() => scopeSelected && deleteUnavailable(scopeSelected.id)}
              onDeleteCatalog={() => scopeSelected && void deleteCatalogCombo(scopeSelected)}
              catalogDeleteBusyId={catalogDeleteBusyId}
              onPublish={() => scopeSelected && requestCatalogPublish(scopeSelected)}
              onMerge={() => scopeSelected && mergeLocal(scopeSelected.id)}
              latestCatalogRevision={
                itemById.get(scopeSelected?.local?.publishedId ?? "")?.published?.revision ?? null
              }
              canMerge={Boolean(
                scopeSelected?.local?.publishedId &&
                itemById.get(scopeSelected.local.publishedId)?.published,
              )}
            />
          </Box>
        </>
      ) : (
        <>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Stack spacing={2}>
              <Stack
                direction="row"
                sx={{
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 1,
                }}
              >
                <Typography variant="h6">
                  All combos · {filtered.length} of {items.length}
                </Typography>
                {!readOnly && (
                  <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                    {recordComboButton}
                    {controllerBindingsButton}
                  </Box>
                )}
              </Stack>
              <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                <TextField
                  size="small"
                  label="Search"
                  value={raw.search}
                  onChange={(e) => updateRaw("search", e.target.value)}
                />
                {!readOnly && (
                  <SelectField
                    label="Source"
                    value={raw.source}
                    options={[
                      ["all", "All"],
                      ["Catalog", "Catalog"],
                      ["Candidate", "Candidate"],
                      ["Local", "Local"],
                      ["Unavailable", "Unavailable"],
                    ]}
                    onChange={(v) => {
                      updateRaw("source", v);
                      if (v === "Candidate" && !candidatesLoaded && !candidatesLoading)
                        enableCandidates();
                    }}
                  />
                )}
                <SelectField
                  label="Character"
                  value={raw.character}
                  options={[
                    ["all", "All"],
                    ...characters.map((id): [string, string] => [id, displayName(id)]),
                  ]}
                  onChange={(v) => updateRaw("character", v)}
                />
                <SelectField
                  label="Support"
                  value={raw.support}
                  options={[
                    ["all", "All"],
                    ...[...new Set(items.map((item) => item.supportId))]
                      .sort()
                      .map((id): [string, string] => [id, displayName(id)]),
                  ]}
                  onChange={(v) => updateRaw("support", v)}
                />
                <SelectField
                  label="Starter"
                  value={raw.starter}
                  options={[
                    ["all", "All"],
                    ...[...new Set(items.map((item) => item.starter))]
                      .sort()
                      .map((id): [string, string] => [id, id]),
                  ]}
                  onChange={(v) => updateRaw("starter", v)}
                />
                <SelectField
                  label="Position"
                  value={raw.position}
                  options={[
                    ["all", "All"],
                    ...[
                      ...new Set(
                        items.map((item) => item.screenPosition.toLowerCase()).filter(Boolean),
                      ),
                    ]
                      .sort()
                      .map((id): [string, string] => [id, id]),
                  ]}
                  onChange={(v) => updateRaw("position", v)}
                />
                {!readOnly && (
                  <SelectField
                    label="Status"
                    value={raw.status}
                    options={[
                      ["all", "All"],
                      ["", "Blank"],
                      ...comboStatuses.map((v): [string, string] => [v, v]),
                    ]}
                    onChange={(v) => updateRaw("status", v)}
                  />
                )}
                <SelectField
                  label="Hitconfirm"
                  value={raw.hitconfirm}
                  options={[
                    ["all", "All"],
                    ["yes", "Yes"],
                    ["no", "No"],
                    ["unknown", "Unknown"],
                  ]}
                  onChange={(v) => updateRaw("hitconfirm", v)}
                />
                <SelectField
                  label="Counterhit"
                  value={raw.counterhit}
                  options={[
                    ["all", "All"],
                    ["yes", "Required"],
                    ["no", "Not required"],
                    ["unknown", "Unknown"],
                  ]}
                  onChange={(v) => updateRaw("counterhit", v)}
                />
                <SelectField
                  label="Media"
                  value={raw.media}
                  options={[
                    ["all", "All"],
                    ["No video", "No video"],
                    ["No YouTube video", "No YouTube video"],
                  ]}
                  onChange={(v) => updateRaw("media", v)}
                />
                <TextField
                  size="small"
                  type="number"
                  label="Min damage"
                  value={raw.minDamage}
                  onChange={(e) => updateRaw("minDamage", e.target.value)}
                  sx={{ width: 120 }}
                />
                <TextField
                  size="small"
                  type="number"
                  label="Max pips"
                  value={raw.maxPips}
                  onChange={(e) => updateRaw("maxPips", e.target.value)}
                  sx={{ width: 105 }}
                />
                <TextField
                  size="small"
                  type="number"
                  label="Max flow"
                  value={raw.maxFlow}
                  onChange={(e) => updateRaw("maxFlow", e.target.value)}
                  sx={{ width: 105 }}
                />
                <SelectField
                  label="Max difficulty"
                  value={raw.maxDifficulty}
                  options={[
                    ["", "Any"],
                    ...[1, 2, 3, 4, 5].map((n): [string, string] => [String(n), String(n)]),
                  ]}
                  onChange={(v) => updateRaw("maxDifficulty", v)}
                />
                <Button onClick={() => setRaw(emptyRaw())}>Clear filters</Button>
                <Button onClick={() => setShowColumns((value) => !value)}>Columns</Button>
              </Box>
              {appliedRawFilters.length > 0 && (
                <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 0.75 }}>
                  <Typography variant="caption" color="text.secondary">
                    Applied filters
                  </Typography>
                  {appliedRawFilters.map(([key, label]) => (
                    <Chip
                      key={key}
                      size="small"
                      label={label}
                      onDelete={() => updateRaw(key, emptyRaw()[key])}
                    />
                  ))}
                </Box>
              )}
              {showColumns && (
                <Stack direction="row" spacing={0.5} sx={{ flexWrap: "wrap" }}>
                  {visibleRawColumns.map(([id, label]) => (
                    <Chip
                      key={id}
                      label={label}
                      clickable
                      color={columns.has(id) ? "primary" : "default"}
                      onClick={() =>
                        setColumns((old) => {
                          const next = new Set(old);
                          if (next.has(id)) next.delete(id);
                          else next.add(id);
                          return next;
                        })
                      }
                    />
                  ))}
                </Stack>
              )}
              <Box sx={{ overflowX: "auto" }}>
                <Box
                  component="table"
                  sx={{
                    borderCollapse: "collapse",
                    minWidth: 1100,
                    width: "100%",
                    textAlign: "left",
                    "& th, & td": {
                      borderBottom: 1,
                      borderColor: "divider",
                      px: 1,
                      py: 1,
                      whiteSpace: "nowrap",
                    },
                    "& tbody tr:hover": { bgcolor: "action.hover" },
                  }}
                >
                  <thead>
                    <tr>
                      {visibleRawColumns
                        .filter(([id]) => columns.has(id))
                        .map(([id, label]) => (
                          <th key={id}>
                            <Button
                              size="small"
                              onClick={() =>
                                setSort((old) => ({
                                  column: id,
                                  descending: old.column === id ? !old.descending : false,
                                }))
                              }
                            >
                              {label}
                              {sort.column === id ? (sort.descending ? " ↓" : " ↑") : ""}
                            </Button>
                          </th>
                        ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((item) => (
                      <tr
                        key={item.id}
                        tabIndex={0}
                        onClick={() => {
                          setSelectedId(item.id);
                          setReplaceId("");
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") setSelectedId(item.id);
                        }}
                        style={{
                          cursor: "pointer",
                          background: selectedId === item.id ? "rgba(144,202,249,.12)" : undefined,
                        }}
                      >
                        {visibleRawColumns
                          .filter(([id]) => columns.has(id))
                          .map(([id]) => (
                            <td key={id}>
                              {id === "source" && item.candidate ? (
                                <Chip
                                  size="small"
                                  color="secondary"
                                  label={`Candidate · ${candidateReviewStatus(item.candidate)}`}
                                />
                              ) : id === "source" && item.local ? (
                                <Chip
                                  size="small"
                                  color="info"
                                  label={item.local.originCatalog ? "Local revision" : "Local"}
                                />
                              ) : id === "source" && item.published ? (
                                <Stack direction="row" spacing={0.5}>
                                  <Chip size="small" color="secondary" label="Catalog" />
                                  {locallyEditedCatalogIds.has(item.id) && (
                                    <Chip size="small" color="info" label="Local edits" />
                                  )}
                                </Stack>
                              ) : id === "damage" ? (
                                item.damage || "—"
                              ) : (
                                (field(
                                  item,
                                  entry(item.id),
                                  id,
                                  gapFor(item.id),
                                  tagsFor(item.id),
                                ) ?? "—")
                              )}
                            </td>
                          ))}
                      </tr>
                    ))}
                  </tbody>
                </Box>
              </Box>
            </Stack>
          </Paper>
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", lg: "minmax(0, 1fr) minmax(320px, .6fr)" },
              gap: 2,
              alignItems: "start",
            }}
          >
            <ComboDetail
              active={active}
              readOnly={readOnly}
              getScopePortrait={getScopePortrait}
              compatibilityEdit={compatibilityEdit}
              item={selected}
              hasLocalEdits={Boolean(
                selected?.published && locallyEditedCatalogIds.has(selected.id),
              )}
              mediaGap={selected ? gapFor(selected.id) : null}
              recordingLink={selected ? workspace.recordingLinks[selected.id] : undefined}
              linkedYouTubeUrl={selected ? linkedYouTubeUrlFor(selected.id) : ""}
              removedYouTubeVideoIds={workspace.removedYouTubeVideoIds[selected?.id ?? ""] ?? []}
              onRemoveYouTubeVideo={(videoId) =>
                selected && removeYouTubeVideo(selected.id, videoId)
              }
              onRestoreYouTubeVideos={() => selected && restoreYouTubeVideos(selected.id)}
              linkedRecording={
                recordingsById.get(
                  workspace.recordingLinks[selected?.id ?? ""]?.recordingId ?? "",
                ) ?? null
              }
              onInputsUpdated={refreshRecordings}
              onRenderedRecording={async (rendered) => {
                if (!selected) return;
                saveRecordingLink(selected.id, rendered);
                await refreshRecordings();
              }}
              recordingApiAvailable={Boolean(window.electronAPI?.recordings)}
              recordingDisabledReason={recordingDisabledReason}
              onRecord={() => selected && void startComboRecording(selected)}
              recordingsLoaded={recordingsLoaded}
              recordingsError={recordingsError}
              onChooseRecording={() => {
                if (!selected) return;
                setRecordingPickerId(selected.id);
                void refreshRecordings();
              }}
              onUnlinkRecording={() => selected && unlinkRecording(selected.id)}
              candidateSubmission={
                selected ? workspace.candidateSubmissions[selected.id] : undefined
              }
              candidateAccessDenied={candidateAccessDenied}
              candidateSubmitting={candidateSubmitting}
              candidateProgress={candidateProgress}
              onSubmitCandidate={() => selected && void submitCandidate(selected)}
              onCandidateChanged={onCandidateChanged}
              candidateRecording={
                selected?.candidate
                  ? savedCandidateRecording(
                      selected.candidate,
                      recordings,
                      workspace.recordingLinks,
                    )
                  : null
              }
              onCandidateRecordingSaved={linkCandidateRecording}
              personal={detailEntry}
              updateEntry={updateEntry}
              tagInput={tagInput}
              setTagInput={setTagInput}
              onEdit={() => selected?.local && openLocalEdit(selected.local)}
              onStagePublished={() => selected && openRevisionDraft(selected)}
              onDelete={() => selected && deleteLocal(selected.id)}
              onDeleteUnavailable={() => selected && deleteUnavailable(selected.id)}
              onDeleteCatalog={() => selected && void deleteCatalogCombo(selected)}
              catalogDeleteBusyId={catalogDeleteBusyId}
              onPublish={() => selected && requestCatalogPublish(selected)}
              onMerge={() => selected && mergeLocal(selected.id)}
              latestCatalogRevision={
                itemById.get(selected?.local?.publishedId ?? "")?.published?.revision ?? null
              }
              canMerge={Boolean(
                selected?.local?.publishedId && itemById.get(selected.local.publishedId)?.published,
              )}
            />
            {!readOnly && selected && comparison.length > 0 && (
              <Paper variant="outlined" sx={{ p: 2 }}>
                <Typography variant="h6">Compare with my current route</Typography>
                <SelectField
                  label="Current Using route"
                  value={replaceId}
                  options={[
                    ["", "Choose a route"],
                    ...comparison.map((item): [string, string] => {
                      const name = comboDisplayName(item, entry(item.id));
                      return [item.id, name ? `${name} · ${item.id}` : item.id];
                    }),
                  ]}
                  onChange={setReplaceId}
                  width={220}
                />
                {replaceId && (
                  <Stack spacing={1} sx={{ mt: 1 }}>
                    <Typography variant="body2">
                      Current:{" "}
                      {comparison.find((item) => item.id === replaceId)?.damage || "unknown"} damage
                      · {comparison.find((item) => item.id === replaceId)?.pips} pips
                    </Typography>
                    <Typography variant="body2">
                      Candidate: {selected.damage || "unknown"} damage · {selected.pips} pips
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Use instead retires the current route and assigns its
                      {entry(replaceId).role ? ` ${entry(replaceId).role} role` : " unset role"}
                      {entry(replaceId).condition
                        ? ` and condition “${entry(replaceId).condition}”`
                        : " and no condition"}{" "}
                      to this candidate.
                    </Typography>
                    <Button variant="contained" onClick={useInstead}>
                      Use instead
                    </Button>
                  </Stack>
                )}
              </Paper>
            )}
          </Box>
        </>
      )}
      <Dialog
        open={routeAudit !== null}
        onClose={() => setRouteAudit(null)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>Combo route format check</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={1.5}>
            <Typography variant="body2" color="text.secondary">
              Checked {routeAuditCheckedCount} {routeAuditScope === "all" ? "loaded" : "local"}
              combos. Shared combos are included only for the signed-in catalog owner. Existing
              routes were not changed. Use one space between moves; keep ~ attached to stance
              followups. Inputs are uppercase except j.
            </Typography>
            {routeAudit?.length === 0 && (
              <Alert severity="success">All checked routes match.</Alert>
            )}
            {routeAudit?.map((issue) => (
              <Paper key={`${issue.source}:${issue.id}`} variant="outlined" sx={{ p: 1.5 }}>
                <Stack spacing={1}>
                  <Typography variant="subtitle2">
                    {issue.source} · {issue.id}
                  </Typography>
                  <Typography variant="body2" color="error.main">
                    {issue.error}
                  </Typography>
                  <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>
                    Current: {issue.route}
                  </Typography>
                  {issue.suggested !== issue.route && (
                    <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>
                      Suggested: {issue.suggested}
                    </Typography>
                  )}
                  <Button
                    size="small"
                    sx={{ alignSelf: "flex-start" }}
                    onClick={() => {
                      const item = itemById.get(issue.id);
                      if (item) {
                        onSelectionChange?.({
                          characterId: item.characterId,
                          supportId: item.supportId,
                        });
                        setWorkspace((old) => ({
                          ...old,
                          characterId: item.characterId,
                          supportId: item.supportId,
                          starter: item.starter,
                        }));
                        setStatusFilter("all");
                        setCandidateOnly(false);
                      }
                      setSelectedId(issue.id);
                      setRouteAudit(null);
                    }}
                  >
                    Review combo
                  </Button>
                </Stack>
              </Paper>
            ))}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => void recheckRoutes()} disabled={routeAuditChecking}>
            {routeAuditChecking ? "Checking…" : "Recheck"}
          </Button>
          <Button onClick={() => setRouteAudit(null)}>Close</Button>
        </DialogActions>
      </Dialog>
      <LocalComboDialog
        draft={localDraft}
        personal={localDraft?.id ? entry(localDraft.id) : emptyPersonalEntry()}
        highlightSubmissionFields={localEditor?.highlightSubmissionFields ?? false}
        onChooseSubmissionRecording={
          submissionSourceId &&
          !candidateUploadRecording(submissionSourceId) &&
          !candidateUploadRecording(localDraft?.id ?? "")
            ? () => {
                setRecordingPickerId(submissionSourceId);
                void refreshRecordings();
              }
            : undefined
        }
        onClose={() => setLocalEditor(null)}
        onSave={saveLocal}
      />
      <PublishDialog
        item={itemById.get(publishId ?? "") ?? null}
        candidateSubmissionId={
          workspace.candidateSubmissions[publishId ?? ""]?.originCandidateId ??
          workspace.candidateSubmissions[publishId ?? ""]?.id ??
          ""
        }
        linkedRecording={
          recordings.find(
            (recording) =>
              recording.id === workspace.recordingLinks[publishId ?? ""]?.recordingId &&
              isLocalMp4(recording),
          ) ?? null
        }
        linkedYouTubeUrl={linkedYouTubeUrlFor(publishId ?? "")}
        removedYouTubeVideoIds={workspace.removedYouTubeVideoIds[publishId ?? ""] ?? []}
        onClose={() => setPublishId(null)}
        onPublished={onPublished}
        onYouTubeUploaded={(url) =>
          setWorkspace((old) => ({
            ...old,
            localCombos: old.localCombos.map((combo) =>
              combo.id === publishId ? { ...combo, youtubeUrl: url } : combo,
            ),
          }))
        }
        onVideoLinked={refreshRecordings}
      />
      <Dialog
        open={Boolean(recordingPickerId)}
        onClose={() => !importingMp4 && setRecordingPickerId(null)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>Link a local MP4</DialogTitle>
        <DialogContent dividers>
          <VideoPicker
            label="Local MP4"
            disableClearable
            autoFocus
            localMp4Only
            recordings={recordings}
            onRecordingsChanged={setRecordings}
            onBusyChange={setImportingMp4}
            recordingId={workspace.recordingLinks[recordingPickerId ?? ""]?.recordingId ?? ""}
            onChange={(selection) => {
              if (recordingPickerId && selection?.kind === "recording") {
                setRecordings((current) => [
                  ...current.filter((item) => item.id !== selection.recording.id),
                  selection.recording,
                ]);
                linkRecording(recordingPickerId, selection.recording);
              }
            }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRecordingPickerId(null)} disabled={importingMp4}>
            Cancel
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog
        open={Boolean(pendingRecordingChange)}
        onClose={() => {
          if (!recordingChangeBusy) setPendingRecordingChange(null);
        }}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>
          {pendingRecordingChange?.nextRecording
            ? "Replace recording link?"
            : "Remove recording link?"}
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={1.5}>
            <Typography>
              The currently linked recording is{" "}
              {pendingRecordingChange?.previousLink.name ||
                pendingRecordingChange?.previousLink.recordingId}
              . Choose whether to keep it in the recording library or permanently delete its local
              MP4.
            </Typography>
            {pendingRecordingChange?.nextRecording && (
              <Typography variant="body2">
                New recording: {pendingRecordingChange.nextRecording.name}
              </Typography>
            )}
            {sharedRecordingLinkCount > 0 && (
              <Alert severity="warning">
                This MP4 is linked to {sharedRecordingLinkCount} other combo
                {sharedRecordingLinkCount === 1 ? "" : "s"}. Remove those links before deleting it.
              </Alert>
            )}
            {!previousRecording || !isLocalMp4(previousRecording) ? (
              <Alert severity="info">
                The linked recording has no available local MP4 to delete. You can still change its
                link.
              </Alert>
            ) : recordings.some(
                (recording) =>
                  recording.clip?.sourceRecordingId ===
                  pendingRecordingChange?.previousLink.recordingId,
              ) ? (
              <Alert severity="warning">
                Clips made from this MP4 will remain, but their original recording link will no
                longer be available.
              </Alert>
            ) : null}
            {recordingChangeError && <Alert severity="error">{recordingChangeError}</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPendingRecordingChange(null)} disabled={recordingChangeBusy}>
            Cancel
          </Button>
          <Button
            onClick={() => void completeRecordingChange(false)}
            disabled={recordingChangeBusy}
          >
            {previousRecording && isLocalMp4(previousRecording) ? "Keep MP4" : "Keep recording"}
          </Button>
          <Button
            color="error"
            variant="contained"
            onClick={() => void completeRecordingChange(true)}
            disabled={recordingChangeBusy || !canDeletePreviousMp4}
          >
            {recordingChangeBusy ? "Deleting…" : "Delete MP4"}
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}

function ComboDetailSummary({
  item,
  personal,
  tagInput,
  setTagInput,
  onTagsChange,
}: {
  item: ComboItem;
  personal: PersonalComboEntry;
  tagInput: string;
  setTagInput: (value: string) => void;
  onTagsChange?: (tags: string[]) => void;
}) {
  const difficulty = effectiveDifficulty(item, personal);
  return (
    <Stack spacing={1} sx={{ alignItems: "flex-end", ml: "auto", minWidth: 0, maxWidth: "100%" }}>
      <Stack
        direction="row"
        useFlexGap
        sx={{ flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end", gap: 1.5 }}
      >
        <Stack spacing={0.5} sx={{ alignItems: "flex-end" }}>
          <Chip size="small" label={`Difficulty ${difficulty ?? "—"}`} variant="outlined" />
          {difficulty !== null && (
            <Typography variant="caption" color="text.secondary">
              {personal.difficulty !== null ? "My difficulty" : "Editor difficulty"}
            </Typography>
          )}
        </Stack>
        <Stack spacing={0.5} sx={{ alignItems: "flex-end" }}>
          <ComboPipIcons pips={item.pips} />
          <ComboFlowMeter flow={item.flow} />
        </Stack>
        <Box sx={{ textAlign: "right" }}>
          <Typography variant="h5" sx={{ fontWeight: 800 }}>
            {item.damage || "—"}
          </Typography>
          <Typography variant="caption">damage</Typography>
        </Box>
      </Stack>
      {onTagsChange && (
        <Box
          component="form"
          onSubmit={(event) => {
            event.preventDefault();
            const tag = tagInput.trim().replace(/^#/, "").toLowerCase();
            if (tag && !personal.tags.includes(tag)) onTagsChange([...personal.tags, tag]);
            setTagInput("");
          }}
          sx={{ display: "flex", gap: 1, width: "100%", maxWidth: 250 }}
        >
          <TextField
            size="small"
            label="Add tag"
            value={tagInput}
            onChange={(event) => setTagInput(event.target.value)}
            sx={{ flex: 1, minWidth: 0 }}
          />
          <Button type="submit" size="small" variant="contained" color="info">
            Add
          </Button>
        </Box>
      )}
      {personal.tags.length > 0 && (
        <Stack
          direction="row"
          useFlexGap
          sx={{
            flexWrap: "wrap",
            justifyContent: "flex-end",
            maxWidth: "min(100%, 280px)",
            gap: 0.5,
          }}
        >
          {personal.tags.map((tag) => (
            <Chip
              key={tag}
              size="small"
              label={`#${tag}`}
              variant="outlined"
              onDelete={
                onTagsChange
                  ? () => onTagsChange(personal.tags.filter((value) => value !== tag))
                  : undefined
              }
              sx={{ maxWidth: "100%" }}
            />
          ))}
        </Stack>
      )}
    </Stack>
  );
}

function ComboDetail({
  active,
  readOnly = false,
  getScopePortrait,
  compatibilityEdit,
  item,
  hasLocalEdits,
  mediaGap,
  recordingLink,
  linkedYouTubeUrl,
  removedYouTubeVideoIds,
  onRemoveYouTubeVideo,
  onRestoreYouTubeVideos,
  linkedRecording,
  onInputsUpdated,
  onRenderedRecording,
  recordingApiAvailable,
  recordingDisabledReason,
  onRecord,
  recordingsLoaded,
  recordingsError,
  onChooseRecording,
  onUnlinkRecording,
  candidateSubmission,
  candidateAccessDenied,
  candidateSubmitting,
  candidateProgress,
  onSubmitCandidate,
  onCandidateChanged,
  candidateRecording,
  onCandidateRecordingSaved,
  personal,
  updateEntry,
  tagInput,
  setTagInput,
  onEdit,
  onStagePublished,
  onDelete,
  onDeleteUnavailable,
  onDeleteCatalog,
  catalogDeleteBusyId,
  onPublish,
  onMerge,
  latestCatalogRevision,
  canMerge,
}: {
  active: boolean;
  readOnly?: boolean;
  getScopePortrait: GetScopePortrait;
  compatibilityEdit?: ComboCompatibilityEdit;
  item: ComboItem | null;
  hasLocalEdits: boolean;
  mediaGap: ComboMediaGap;
  recordingLink?: { recordingId: string; name: string };
  linkedYouTubeUrl: string;
  removedYouTubeVideoIds: readonly string[];
  onRemoveYouTubeVideo: (videoId: string) => void;
  onRestoreYouTubeVideos: () => void;
  linkedRecording: RecordedVideo | null;
  onInputsUpdated: () => Promise<void>;
  onRenderedRecording: (recording: RecordedVideo) => Promise<void>;
  recordingApiAvailable: boolean;
  recordingDisabledReason: string;
  onRecord: () => void;
  recordingsLoaded: boolean;
  recordingsError: string;
  onChooseRecording: () => void;
  onUnlinkRecording: () => void;
  candidateSubmission?: { id: string; submittedAt: string };
  candidateAccessDenied: boolean;
  candidateSubmitting: boolean;
  candidateProgress: number | null;
  onSubmitCandidate: () => void;
  onCandidateChanged: (candidate: ComboCandidate, recording?: RecordedVideo) => Promise<void>;
  candidateRecording: RecordedVideo | null;
  onCandidateRecordingSaved: (candidate: ComboCandidate, recording: RecordedVideo) => void;
  personal: PersonalComboEntry;
  updateEntry: (id: string, patch: Partial<PersonalComboEntry>) => void;
  tagInput: string;
  setTagInput: (value: string) => void;
  onEdit: () => void;
  onStagePublished: () => void;
  onDelete: () => void;
  onDeleteUnavailable: () => void;
  onDeleteCatalog: () => void;
  catalogDeleteBusyId: string | null;
  onPublish: () => void;
  onMerge: () => void;
  latestCatalogRevision: number | null;
  canMerge: boolean;
}) {
  const [labatarYouTubeReady, setLabatarYouTubeReady] = useState(false);
  const [failedYouTube, setFailedYouTube] = useState<{ key: string; message: string } | null>(null);
  const [localVideoTimeMs, setLocalVideoTimeMs] = useState(0);
  const [renderingInputOverlay, setRenderingInputOverlay] = useState(false);
  const [overlayNeedsRefresh, setOverlayNeedsRefresh] = useState(false);
  const [overlayEditsPending, setOverlayEditsPending] = useState(false);
  const [inputOverlayError, setInputOverlayError] = useState("");
  const [inputOverlayNotice, setInputOverlayNotice] = useState("");
  useEffect(() => setLocalVideoTimeMs(0), [linkedRecording?.id, candidateRecording?.id]);
  useEffect(() => {
    let cancelled = false;
    setLabatarYouTubeReady(false);
    const api = window.electronAPI?.recordings;
    if (!item || !api) return;
    const checkConnection = () => {
      void api
        .getYouTubeUploadStatus({ destination: "combos" })
        .then((status) => {
          if (!cancelled) setLabatarYouTubeReady(status.configured && status.connected);
        })
        .catch(() => {
          if (!cancelled) setLabatarYouTubeReady(false);
        });
    };
    checkConnection();
    window.addEventListener("focus", checkConnection);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", checkConnection);
    };
  }, [item?.id]);
  const recording = linkedRecording && isLocalMp4(linkedRecording) ? linkedRecording : null;
  useEffect(() => {
    setOverlayNeedsRefresh(false);
    setOverlayEditsPending(false);
  }, [recording?.id]);
  if (!item)
    return (
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Typography color="text.secondary">Select a combo to see its details.</Typography>
      </Paper>
    );
  const notes = normalizeComboNotes(
    item.candidate?.combo.notes ?? item.local?.editorNotes ?? item.published?.notes,
  );
  const youtubeVideo = comboYouTubeVideo(item, linkedYouTubeUrl, removedYouTubeVideoIds);
  const youtubeKey = youtubeVideo?.videoId ? `${item.id}:${youtubeVideo.videoId}` : "";
  const youtubeError = failedYouTube?.key === youtubeKey ? failedYouTube.message : "";
  const showLocalVideoActions = !youtubeVideo?.videoId || Boolean(youtubeError);
  const editorName =
    item.candidate?.combo.name ??
    item.local?.editorName ??
    item.local?.publishedBase?.name ??
    item.published?.name ??
    "";
  const editorDifficulty =
    item.candidate?.combo.difficulty ??
    item.local?.editorDifficulty ??
    item.local?.publishedBase?.difficulty ??
    item.published?.difficulty ??
    null;
  const nameSource = personal.name.trim()
    ? "My name"
    : item.name.trim()
      ? item.local && !item.local.originCatalog
        ? "Local combo name"
        : "Editor name"
      : "";
  const canRenderInputOverlay =
    recording?.comboInputCapture &&
    (recording.processedComboInput?.presses.length ?? 0) > 0 &&
    (!recording.inputOverlayRendered ||
      (Boolean(recording.clip?.sourceRecordingId) &&
        (overlayNeedsRefresh ||
          !recording.inputOverlayEditsSha256 ||
          (recording.processedComboInput?.source.editsSha256 != null &&
            recording.processedComboInput.source.editsSha256 !==
              recording.inputOverlayEditsSha256))));
  const displayedRecording = item.candidate ? candidateRecording : recording;
  const candidatePreviewUrl =
    item.candidate && isActiveCandidate(item.candidate)
      ? `labatar-media://candidate/${item.candidate.id}`
      : null;
  const videoUrl = displayedRecording?.url ?? candidatePreviewUrl;
  const hasVideoControls = Boolean(
    showLocalVideoActions || recordingLink || removedYouTubeVideoIds.length,
  );
  const videoControls = (
    <Stack spacing={1.5}>
      {(showLocalVideoActions || recordingLink || removedYouTubeVideoIds.length > 0) && (
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
          {showLocalVideoActions && (
            <>
              {!displayedRecording && (
                <Tooltip title={recordingDisabledReason}>
                  <span>
                    <Button
                      size="small"
                      variant="contained"
                      color="info"
                      onClick={onRecord}
                      disabled={Boolean(recordingDisabledReason)}
                    >
                      Record for this combo
                    </Button>
                  </span>
                </Tooltip>
              )}
              <Button
                size="small"
                variant={recordingLink ? "outlined" : "contained"}
                color="info"
                onClick={onChooseRecording}
                disabled={!recordingApiAvailable}
              >
                {recordingLink ? "Replace recording link" : "Link local MP4"}
              </Button>
            </>
          )}
          {recordingLink && (
            <Button size="small" color="info" onClick={onUnlinkRecording}>
              Remove recording link
            </Button>
          )}
          {removedYouTubeVideoIds.length > 0 && (
            <Button size="small" color="info" onClick={onRestoreYouTubeVideos}>
              Restore removed YouTube {removedYouTubeVideoIds.length === 1 ? "link" : "links"}
            </Button>
          )}
        </Box>
      )}
      {showLocalVideoActions && !recordingApiAvailable && (
        <Typography variant="caption" color="text.secondary">
          Local video links require the desktop app.
        </Typography>
      )}
    </Stack>
  );
  const mediaContent = (
    <>
      {(videoUrl || recordingLink) && (
        <Box>
          {displayedRecording && recordingApiAvailable ? (
            <Suspense fallback={<CircularProgress size={26} />}>
              <RecordingViewer
                key={displayedRecording.id}
                active={active}
                refreshToken={displayedRecording.modifiedAt}
                mode="recordings"
                panelOnly
                embeddedCombo
                selectedRecordingId={displayedRecording.id}
                onPlaybackTimeMs={setLocalVideoTimeMs}
              />
            </Suspense>
          ) : (
            videoUrl && (
              <Box
                component="video"
                key={`${videoUrl}:${displayedRecording?.modifiedAt ?? 0}`}
                src={
                  displayedRecording ? `${videoUrl}?v=${displayedRecording.modifiedAt}` : videoUrl
                }
                controls
                preload="metadata"
                onTimeUpdate={(event) =>
                  setLocalVideoTimeMs(Math.round(event.currentTarget.currentTime * 1000))
                }
                sx={{ width: "100%", maxHeight: 360, bgcolor: "black" }}
              />
            )
          )}
          {recordingLink &&
            !recording &&
            (linkedRecording ? (
              <Alert severity="info">Linked recording has no local MP4.</Alert>
            ) : recordingApiAvailable && !recordingsLoaded && !recordingsError ? (
              <Typography variant="body2" color="text.secondary">
                Loading local video…
              </Typography>
            ) : (
              <Alert severity="warning">Linked video unavailable.</Alert>
            ))}
          {recordingsError && recordingLink && <Alert severity="error">{recordingsError}</Alert>}
        </Box>
      )}
      {youtubeVideo?.videoId && youtubeVideo.source !== "Catalog" && (
        <Typography variant="subtitle2">{youtubeVideo.source} YouTube video</Typography>
      )}
      {youtubeVideo?.videoId ? (
        youtubeError ? (
          <Alert severity="warning">
            <Stack spacing={1}>
              <Typography variant="body2">{youtubeError}</Typography>
              <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap" }}>
                <Button size="small" onClick={() => setFailedYouTube(null)}>
                  Retry
                </Button>
                {!readOnly && (
                  <Button
                    size="small"
                    onClick={() => {
                      onRemoveYouTubeVideo(youtubeVideo.videoId!);
                      setFailedYouTube(null);
                    }}
                  >
                    Remove YouTube link
                  </Button>
                )}
              </Stack>
            </Stack>
          </Alert>
        ) : (
          <Box sx={{ width: "100%", aspectRatio: "16 / 9" }}>
            <YouTubeRecordingPlayer
              key={youtubeKey}
              videoId={youtubeVideo.videoId}
              title={`Combo video: ${item.route}`}
              startSeconds={youtubeVideo.startSeconds}
              privacyEnhanced
              sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
              onError={(message) => setFailedYouTube({ key: youtubeKey, message })}
            />
          </Box>
        )
      ) : youtubeVideo ? (
        <Alert severity="warning">
          The {youtubeVideo.source.toLowerCase()} YouTube link is invalid. Review it before
          publishing.
        </Alert>
      ) : (
        <Typography variant="body2" color="text.secondary">
          No YouTube video linked.
        </Typography>
      )}
    </>
  );
  return (
    <Paper variant="outlined" sx={{ p: 2, minWidth: 0 }}>
      <Stack spacing={2}>
        <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", gap: 2 }}>
          {!readOnly &&
            (item.local ||
              item.published ||
              item.source === "Unavailable" ||
              candidateSubmission ||
              (recording && recordingApiAvailable && window.electronAPI?.comboCandidates)) && (
              <Stack spacing={1} sx={{ flex: "1 1 200px", minWidth: 0 }}>
                <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                  {item.published && (
                    <Button size="small" variant="outlined" color="info" onClick={onStagePublished}>
                      Edit catalog combo locally
                    </Button>
                  )}
                  {item.published && window.electronAPI?.catalogPublisher?.unpublishCombo && (
                    <Button
                      size="small"
                      variant="outlined"
                      color="error"
                      onClick={onDeleteCatalog}
                      disabled={catalogDeleteBusyId !== null}
                    >
                      {catalogDeleteBusyId === item.id
                        ? "Deleting catalog combo…"
                        : "Delete catalog combo"}
                    </Button>
                  )}
                  {item.local && (
                    <>
                      <Button
                        size="small"
                        variant="outlined"
                        color="info"
                        data-guide-anchor="combo-edit-data"
                        onClick={onEdit}
                      >
                        Edit combo data
                      </Button>
                      <Button size="small" color="error" onClick={onDelete}>
                        Delete local combo
                      </Button>
                    </>
                  )}
                  {item.source === "Unavailable" && (
                    <Button size="small" color="error" onClick={onDeleteUnavailable}>
                      Delete saved combo
                    </Button>
                  )}
                  {recordingApiAvailable &&
                    window.electronAPI?.comboCandidates &&
                    (item.local || item.published || recording) && (
                      <Button
                        size="small"
                        variant="contained"
                        color="secondary"
                        data-guide-anchor="combo-submit-candidate"
                        onClick={onSubmitCandidate}
                        disabled={candidateAccessDenied}
                      >
                        {candidateSubmitting
                          ? `Submitting${candidateProgress === null ? "…" : ` ${candidateProgress}%`}`
                          : candidateSubmission
                            ? "Submit another candidate"
                            : "Submit as candidate"}
                      </Button>
                    )}
                  {item.local &&
                    (item.local.needsCatalogPublication ||
                      youtubeVideo?.videoId ||
                      labatarYouTubeReady) && (
                      <Button
                        size="small"
                        variant={
                          item.local.needsCatalogPublication || !youtubeVideo?.videoId
                            ? "contained"
                            : "outlined"
                        }
                        color="secondary"
                        onClick={onPublish}
                      >
                        {item.local.needsCatalogPublication
                          ? "Publish candidate"
                          : youtubeVideo?.videoId
                            ? "Review catalog publication"
                            : "Add YouTube video for catalog"}
                      </Button>
                    )}
                </Box>
                {candidateSubmission && (
                  <Typography variant="caption" color="text.secondary">
                    Submitted as candidate on{" "}
                    {new Date(candidateSubmission.submittedAt).toLocaleString()}.
                  </Typography>
                )}
              </Stack>
            )}
          <ComboDetailSummary
            item={item}
            personal={personal}
            tagInput={tagInput}
            setTagInput={setTagInput}
            onTagsChange={readOnly ? undefined : (tags) => updateEntry(item.id, { tags })}
          />
        </Box>
        <Box sx={{ p: 1.5 }}>
          <Stack spacing={1.5}>
            {!readOnly && hasVideoControls && videoControls}
            {item.candidate ? (
              <ComboCandidateReview
                candidate={item.candidate}
                onChanged={onCandidateChanged}
                savedRecording={candidateRecording}
                onRecordingSaved={(recording) =>
                  onCandidateRecordingSaved(item.candidate!, recording)
                }
                media={mediaContent}
              />
            ) : (
              mediaContent
            )}
          </Stack>
        </Box>
        <Paper variant="outlined" sx={{ p: 1.5 }}>
          <Stack spacing={2}>
            <Box>
              {(item.candidate || item.local || hasLocalEdits || mediaGap) && (
                <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }}>
                  {item.candidate && (
                    <Chip
                      size="small"
                      label={`Candidate · ${candidateReviewStatus(item.candidate)}`}
                      color="secondary"
                      variant="outlined"
                    />
                  )}
                  {item.local && (
                    <Chip
                      size="small"
                      label={item.local.originCatalog ? "Local revision" : "Local"}
                      color="info"
                      variant="outlined"
                    />
                  )}
                  {hasLocalEdits && (
                    <Chip size="small" label="Local edits" color="info" variant="outlined" />
                  )}
                  {mediaGap && (
                    <Chip size="small" label={mediaGap} color="warning" variant="outlined" />
                  )}
                </Stack>
              )}
              {comboDisplayName(item, personal) && (
                <Typography
                  variant="h6"
                  sx={{
                    mt: item.candidate || item.local || hasLocalEdits || mediaGap ? 1 : 0,
                  }}
                >
                  {comboDisplayName(item, personal)}
                </Typography>
              )}
              {nameSource && (
                <Typography variant="caption" color="text.secondary">
                  {nameSource}
                </Typography>
              )}
              {personal.name.trim() && editorName && (
                <Typography variant="body2" color="text.secondary">
                  Editor name: {editorName}
                </Typography>
              )}
            </Box>
            <Box data-guide-anchor="combo-route">
              <Typography variant="overline">Route</Typography>
              <Typography
                sx={{ fontFamily: "monospace", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
              >
                <ComboRouteText route={item.route} notes={notes} />
              </Typography>
            </Box>
            <ComboCompatibilityEditor
              key={item.id}
              value={item.characterCompatibility}
              getScopePortrait={getScopePortrait}
              edit={compatibilityEdit}
            />
            {!readOnly && recording?.comboInputCapture && (
              <Box data-guide-anchor="combo-input-track">
                <ComboInputInspector
                  key={recording.id}
                  recording={recording}
                  playheadMs={localVideoTimeMs}
                  onUpdated={onInputsUpdated}
                  onEdited={() => {
                    setOverlayNeedsRefresh(true);
                    setOverlayEditsPending(true);
                  }}
                  onProcessingComplete={() => setOverlayEditsPending(false)}
                  compact
                />
              </Box>
            )}
            {!readOnly && canRenderInputOverlay && (
              <Stack spacing={1} sx={{ alignItems: "flex-start" }}>
                <Button
                  size="small"
                  variant="outlined"
                  color="info"
                  title={
                    overlayEditsPending
                      ? "Applying saved input edits before rendering."
                      : "Crop the top and bottom HUD, shrink the game view, and place inputs in a black band. Saves a separate MP4."
                  }
                  disabled={renderingInputOverlay || overlayEditsPending}
                  onClick={() => {
                    setRenderingInputOverlay(true);
                    setInputOverlayError("");
                    setInputOverlayNotice("");
                    void window
                      .electronAPI!.recordings.renderComboInputs({ recordingId: recording.id })
                      .then(async (rendered) => {
                        await onRenderedRecording(rendered);
                        setInputOverlayNotice(
                          `Rendered ${rendered.name}. Review the video before uploading.`,
                        );
                      })
                      .catch((error) =>
                        setInputOverlayError(
                          error instanceof Error ? error.message : String(error),
                        ),
                      )
                      .finally(() => setRenderingInputOverlay(false));
                  }}
                >
                  {renderingInputOverlay
                    ? "Rendering input overlay..."
                    : overlayEditsPending
                      ? "Applying edits before rendering..."
                      : recording.inputOverlayRendered
                        ? "Render updated overlay from original"
                        : "Render video with input overlay"}
                </Button>
                {inputOverlayError && <Alert severity="error">{inputOverlayError}</Alert>}
                {inputOverlayNotice && <Alert severity="success">{inputOverlayNotice}</Alert>}
              </Stack>
            )}
            <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap" }}>
              {personal.status && <Chip size="small" label={personal.status} />}
              {personal.role && <Chip size="small" label={personal.role} variant="outlined" />}
              {item.screenPosition && (
                <Chip size="small" label={item.screenPosition} variant="outlined" />
              )}
              {item.hitconfirm !== "unknown" && (
                <Chip size="small" label={`Hitconfirm: ${item.hitconfirm}`} variant="outlined" />
              )}
              {item.counterhit === "yes" && (
                <Chip size="small" label="Counterhit required" variant="outlined" />
              )}
              {comboHasNoInputRecording(recordingLink, recording) && (
                <Chip size="small" label="No input recording" color="warning" />
              )}
            </Stack>
            {personal.condition && (
              <Box>
                <Typography variant="overline">When I use it</Typography>
                <Typography variant="body2">{personal.condition}</Typography>
              </Box>
            )}
            {personal.note && (
              <Box>
                <Typography variant="overline">Personal note</Typography>
                <Typography variant="body2" sx={{ whiteSpace: "pre-wrap" }}>
                  {personal.note}
                </Typography>
              </Box>
            )}
            {personal.status === "Dismissed" && personal.dismissalReason && (
              <Box>
                <Typography variant="overline">Reason for dismissal</Typography>
                <Typography variant="body2">{personal.dismissalReason}</Typography>
              </Box>
            )}
            {notes.length > 0 && (
              <Box>
                <Typography variant="subtitle2">Editor notes</Typography>
                {notes.map((note) => (
                  <Box key={note.id} sx={{ mt: 1 }}>
                    <Typography variant="caption" color="text.secondary">
                      {comboNoteCategoryLabel(note.category)}
                    </Typography>
                    <Typography variant="body2">{note.text}</Typography>
                  </Box>
                ))}
              </Box>
            )}
          </Stack>
        </Paper>
        {!readOnly && (
          <Paper variant="outlined" sx={{ p: 1.5 }}>
            <Stack spacing={2}>
              <Typography variant="subtitle2">Edit my data</Typography>
              <TextField
                size="small"
                label="My name"
                value={personal.name}
                onChange={(event) => updateEntry(item.id, { name: event.target.value })}
                helperText={
                  editorName ? `Editor name: ${editorName}` : "Leave blank to use the combo name"
                }
              />
              <Box
                sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 1 }}
              >
                <SelectField
                  label="Status"
                  value={personal.status}
                  width={0}
                  options={[
                    ["", "Blank / not tracked"],
                    ...comboStatuses.map((status): [string, string] => [status, status]),
                  ]}
                  onChange={(value) => updateEntry(item.id, { status: value as ComboStatus })}
                />
                <SelectField
                  label="Role"
                  value={personal.role}
                  width={0}
                  options={[
                    ["", "Not set"],
                    ["Autopilot", "Autopilot"],
                    ["Situational", "Situational"],
                  ]}
                  onChange={(value) => updateEntry(item.id, { role: value as ComboRole })}
                />
                <SelectField
                  label="My difficulty"
                  value={String(personal.difficulty ?? "")}
                  width={0}
                  options={[
                    ["", `Editor: ${editorDifficulty ?? "unrated"}`],
                    ...[1, 2, 3, 4, 5].map((n): [string, string] => [String(n), String(n)]),
                  ]}
                  onChange={(value) =>
                    updateEntry(item.id, { difficulty: value ? Number(value) : null })
                  }
                />
                <TextField
                  size="small"
                  label="When I use it"
                  value={personal.condition}
                  onChange={(e) => updateEntry(item.id, { condition: e.target.value })}
                  sx={{ gridColumn: { sm: "span 2" } }}
                />
                {personal.status === "Dismissed" && (
                  <TextField
                    size="small"
                    label="Reason for dismissal (optional)"
                    value={personal.dismissalReason}
                    onChange={(e) => updateEntry(item.id, { dismissalReason: e.target.value })}
                    sx={{ gridColumn: { sm: "span 2" } }}
                  />
                )}
                <TextField
                  size="small"
                  label="Personal note"
                  multiline
                  minRows={2}
                  value={personal.note}
                  onChange={(e) => updateEntry(item.id, { note: e.target.value })}
                  sx={{ gridColumn: { sm: "span 2" } }}
                />
              </Box>
            </Stack>
          </Paper>
        )}
        {!readOnly && (!item.candidate || item.local || item.published) && (
          <Paper variant="outlined" sx={{ p: 1.5 }}>
            <Stack spacing={1.5}>
              <Typography variant="subtitle2">Editor / catalog data</Typography>
              {item.local && (
                <>
                  {item.local.publishedId && (
                    <Chip
                      size="small"
                      color="secondary"
                      variant="outlined"
                      label={`Catalog ID: ${item.local.publishedId}`}
                      sx={{ alignSelf: "flex-start" }}
                    />
                  )}
                  {item.local.publishedId && canMerge && (
                    <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap" }}>
                      <Button size="small" variant="outlined" color="info" onClick={onMerge}>
                        Merge catalog update
                      </Button>
                    </Stack>
                  )}
                  {!youtubeVideo?.videoId && (
                    <Typography variant="caption" color="text.secondary">
                      {labatarYouTubeReady || item.local.needsCatalogPublication
                        ? "Catalog publication requires a YouTube video. This form can upload a linked MP4 or accept a YouTube URL."
                        : "Connect the Labatar account (combos) in the recording library to add a YouTube video for catalog."}
                    </Typography>
                  )}
                  {item.local.publishedId &&
                    latestCatalogRevision !== null &&
                    item.local.publishedRevision !== undefined &&
                    latestCatalogRevision > item.local.publishedRevision && (
                      <Alert severity="info">
                        Catalog revision {latestCatalogRevision} is newer than this local copy.
                      </Alert>
                    )}
                </>
              )}
              {!item.local && !item.published && !item.candidate && (
                <Typography variant="body2" color="text.secondary">
                  No editable catalog data is available for this combo.
                </Typography>
              )}
            </Stack>
          </Paper>
        )}
      </Stack>
    </Paper>
  );
}
