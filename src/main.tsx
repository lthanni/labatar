import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";
import SettingsIcon from "@mui/icons-material/Settings";
import HelpOutlinedIcon from "@mui/icons-material/HelpOutlined";
import CreateOutlinedIcon from "@mui/icons-material/CreateOutlined";
import StorageIcon from "@mui/icons-material/Storage";
import FormatListBulletedIcon from "@mui/icons-material/FormatListBulleted";
import PlayCircleOutlinedIcon from "@mui/icons-material/PlayCircleOutlined";
import PeopleAltOutlinedIcon from "@mui/icons-material/PeopleAltOutlined";
import VideocamOutlinedIcon from "@mui/icons-material/VideocamOutlined";
import TuneIcon from "@mui/icons-material/Tune";
import EditNoteIcon from "@mui/icons-material/EditNote";
import ScienceOutlinedIcon from "@mui/icons-material/ScienceOutlined";
import discordSymbol from "./discord-symbol.svg";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  LinearProgress,
  Paper,
  Slider,
  Stack,
  Tab,
  Tabs,
  TextField,
  ThemeProvider,
  Tooltip,
  Typography,
  createTheme,
} from "@mui/material";
import { useDeferredValue, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { AgGridProvider } from "ag-grid-react";
import { AllCommunityModule } from "ag-grid-community";
import "ag-grid-community/styles/ag-grid.css";
import "ag-grid-community/styles/ag-theme-quartz.css";
import { AvatarGrid, type ReplayRow } from "./AvatarGrid";
import {
  groupReplayPlayersBySteamId,
  inferReplayUser,
  resolveGroupedPlayerSelection,
  type ReplayUser,
} from "./replay-player-identity";
import type { AnalysisSummary } from "./AnalyticsSection";
import { useCallback } from "react";
import { ObsRecordingPanel } from "./ObsRecordingPanel";
import { ObsRecordingProvider, useObsRecording } from "./ObsRecordingContext";
import { ObsRailControls } from "./ObsRailControls";
import { PageRail, type PageRailItem } from "./PageRail";
import { hasVisitedLabbing, LabbingPage, type LabbingApi } from "./LabbingPage";
import { MoveCapturePanel } from "./MoveCapturePanel";
import { RecordingViewer } from "./RecordingViewer";
import { TechSection } from "./TechSection";
import { CharactersPage } from "./CharactersPage";
import { ArtworkPanel } from "./ArtworkPanel";
import {
  AnchoredGuide,
  GettingStartedChooser,
  gettingStartedGuideOptions,
  type GettingStartedMenu,
  type GuideMode,
  type GuideStep,
} from "./GettingStartedDialog";
import obsToolsMenu from "./assets/obs-guide/tools-menu.png";
import obsServerSettings from "./assets/obs-guide/server-settings-sanitized.png";
import type { ObsSettings, ObsSourceToggleKey, ObsState, RecordingMetadata } from "./obs-types";
import type {
  ComboInputCapture,
  ProcessedComboInput,
  RecordedVideo,
  RecordingTags,
} from "./recording-types";
import type { DevBlackoutStatus } from "./dev-blackout-types";
import type { RecordingAnalysis } from "./recording-analysis-types";
import type {
  ReplayStagingOptions,
  ReplayStagingPreview,
  ReplayStagingRequest,
  ReplayStagingResult,
  ReplayStagingStatus,
} from "./replay-staging-types";
import type {
  KnownMoveCaptureVariant,
  MoveCaptureState,
  MoveCatalog,
  MoveTakeOutcome,
} from "./move-capture-types";
import type {
  ProcessingConfiguration,
  ProcessingConfigurationResult,
} from "./processing-config-types";
import { techSelectRecordingEvent } from "./tech-types";
import {
  forgetPendingYouTubeUpload,
  pendingYouTubeUploadsChangedEvent,
  pendingYouTubeUploadsFromWork,
  pendingYouTubeUploadUrl,
  readPendingYouTubeUploads,
  savePendingYouTubeUpload,
} from "./youtube-pending-uploads";

type AutomaticMoveRunState = {
  status: "idle" | "countdown" | "running" | "paused" | "completed" | "cancelled" | "error";
  index: number;
  total: number;
  currentMove: string | null;
  phase: string;
  error: string | null;
  runId?: string;
  outcome?: MoveTakeOutcome;
};

declare global {
  interface Window {
    electronAPI?: {
      platform: string;
      labbing?: LabbingApi;
      app: {
        getVersion: () => Promise<string>;
        openDiscord: () => Promise<void>;
        openPlayerLink: (url: string) => Promise<void>;
      };
      processingConfiguration: {
        load: () => Promise<ProcessingConfigurationResult>;
        save: (request: {
          configuration: ProcessingConfiguration;
          expectedRevision: number;
        }) => Promise<ProcessingConfigurationResult>;
        export: () => Promise<string | null>;
        import: (request: {
          expectedRevision: number | null;
        }) => Promise<ProcessingConfigurationResult | null>;
      };
      capture: {
        getState: () => Promise<CaptureState>;
        setSettings: (request: { hotkey: string }) => Promise<CaptureState>;
        setChapterSettings: (request: { hotkey: string }) => Promise<CaptureState>;
        toggle: () => Promise<{ outputPath?: string | null }>;
        addChapter: () => Promise<{ at: string }>;
        setAutoGameChapters: (enabled: boolean) => Promise<CaptureState>;
        setAutoClipManualChapters: (enabled: boolean) => Promise<CaptureState>;
        onState: (listener: (state: CaptureState) => void) => () => void;
      };
      obs: {
        getState: () => Promise<ObsState>;
        getAppState: () => Promise<boolean>;
        getSettings: () => Promise<ObsSettings>;
        selectRecordDirectory: () => Promise<string | null>;
        connect: (request: {
          host: string;
          port: number;
          password?: string;
          rememberPassword?: boolean;
        }) => Promise<ObsState>;
        openApp: () => Promise<boolean>;
        clearPassword: () => Promise<boolean>;
        disconnect: () => Promise<ObsState>;
        prepareProfile: (request: {
          profileName: string;
          recordDirectory: string;
        }) => Promise<{ profileName: string; recordDirectory: string; created: boolean }>;
        setupScenes: (request: { profileName: string; recordDirectory: string }) => Promise<{
          profileName: string;
          recordDirectory: string;
          sceneCollectionName: string;
          scenes: string[];
          monitorCapture: boolean;
          gameAudioMode: "separate" | "window-capture";
          outputResolution: { width: number; height: number } | null;
          pressureFramebarReady: boolean;
          profileCreated: boolean;
        }>;
        setScene: (sceneName: string) => Promise<ObsState>;
        setSourceToggle: (key: ObsSourceToggleKey, enabled: boolean) => Promise<ObsState>;
        startRecording: (request: {
          setup: { profileName: string; recordDirectory: string };
          metadata: RecordingMetadata;
        }) => Promise<{ sessionId: string; startedAt: string; metadata: RecordingMetadata }>;
        startManualRecording: (request: {
          setup: { profileName: string; recordDirectory: string };
          fileNameBase?: string;
        }) => Promise<{ sessionId: string; startedAt: string; metadata: null }>;
        startComboRecording: (request: {
          setup: { profileName: string; recordDirectory: string };
        }) => Promise<{ sessionId: string; startedAt: string; metadata: null }>;
        getComboInputBindings: () => Promise<Record<string, string>>;
        detectControllerButton: () => Promise<string>;
        cancelControllerButtonDetection: () => Promise<void>;
        getControllerBindingArtwork: () => Promise<Record<string, string>>;
        setComboInputBindings: (
          bindings: Record<string, string>,
        ) => Promise<Record<string, string>>;
        stopRecording: () => Promise<{
          outputPath: string | null;
          manifestPath: string | null;
          manifestError: string | null;
        }>;
        setAutomaticRecording: (enabled: boolean) => Promise<ObsState>;
        onState: (listener: (state: ObsState) => void) => () => void;
      };
      updates: {
        onStatus: (listener: (status: UpdateStatus) => void) => () => void;
      };
      replays: {
        getFolder: () => Promise<string | null>;
        importDropped: (files: File[]) => Promise<{ importedCount: number }>;
        chooseImport: () => Promise<{ importedCount: number } | null>;
        importLink: (url: string) => Promise<{ importedCount: number }>;
        getGameFolderStatus: () => Promise<{ folder: string | null; issue: string | null }>;
        selectFolder: () => Promise<string | null>;
        getCachedScan: (folder: string) => Promise<ReplayScanSnapshot | null>;
        scanFolder: (
          folder: string,
          request: { knownRevision: string | null; requestId: string },
        ) => Promise<ReplayScanSnapshot | null>;
        resolvePortraits: (request: {
          pairs: Array<{ character: string; support: string }>;
        }) => Promise<Array<{ portraitUrl: string | null; supportUrl: string | null }>>;
        showInFolder: (request: { ids: string[] }) => Promise<void>;
        zip: (request: { ids: string[]; suggestedName: string }) => Promise<{
          path: string;
          fileCount: number;
        } | null>;
        stagingStatus: () => Promise<ReplayStagingStatus>;
        stagingPreview: (request: ReplayStagingRequest) => Promise<ReplayStagingPreview>;
        stage: (
          request: ReplayStagingRequest & Partial<ReplayStagingOptions>,
        ) => Promise<ReplayStagingResult>;
        restoreStaged: () => Promise<ReplayStagingStatus>;
        onScanProgress: (
          listener: (progress: ReplayScanProgress & { requestId: string }) => void,
        ) => () => void;
      };
      recordings: {
        getWorkState: () => Promise<RecordingWorkItem[]>;
        onWorkState: (listener: (work: RecordingWorkItem[]) => void) => () => void;
        onChanged: (listener: () => void) => () => void;
        onFinalized: (
          listener: (result: {
            sessionId: string;
            recordingId: string | null;
            manifestError: string | null;
          }) => void,
        ) => () => void;
        list: (request?: {
          analysisScope?: "none" | "move-takes" | "all";
          guideVideoIds?: string[];
        }) => Promise<{
          folder: string;
          recordings: RecordedVideo[];
          guideVideoRecordingIds?: Record<string, string>;
        }>;
        combineSets: (request: {
          sets: Array<{ recordingId: string; replayKeys: string[] }>;
        }) => Promise<{ recordingId: string }>;
        splitSets: (request: { recordingId: string }) => Promise<{ sourceCount: number }>;
        getOriginalComboInputs: (request: {
          recordingId: string;
        }) => Promise<ComboInputCapture | null>;
        reprocessComboInputs: (request: { recordingId: string }) => Promise<ProcessedComboInput>;
        setComboInputBindings: (request: {
          recordingId: string;
          bindings: Record<string, string>;
        }) => Promise<ProcessedComboInput>;
        getComboInputBindings: (request: {
          recordingId: string;
        }) => Promise<Record<string, string>>;
        setComboInputEdit: (request: {
          recordingId: string;
          timeMs: number;
          physicalButton: string;
          edit: NonNullable<ProcessedComboInput["presses"][number]["manualEdit"]> | null;
          deferProcessing?: boolean;
        }) => Promise<ProcessedComboInput | { deferred: true }>;
        importComboMp4: () => Promise<string | null>;
        importMp4: () => Promise<string | null>;
        getChapters: (request: {
          recordingId: string;
        }) => Promise<Array<{ startMs: number; title: string }>>;
        openFrameReader: (request: { recordingId: string }) => Promise<{
          sessionId: string;
          frameRate: number;
        }>;
        readFrame: (request: { sessionId: string; frameIndex: number }) => Promise<{
          frameIndex: number;
          data: string;
        }>;
        closeFrameReader: (request: { sessionId: string }) => Promise<boolean>;
        exportClip: (request: {
          recordingId: string;
          startTime: number;
          endTime: number;
        }) => Promise<RecordedVideo>;
        exportClipFast: (request: {
          recordingId: string;
          startTime: number;
          endTime: number;
        }) => Promise<RecordedVideo>;
        exportCaption: (request: {
          recordingId: string;
          caption: string;
          startTime?: number;
          endTime?: number;
        }) => Promise<RecordedVideo>;
        renderComboInputs: (request: { recordingId: string }) => Promise<RecordedVideo>;
        trimClip: (request: {
          recordingId: string;
          startTime: number;
          endTime: number;
          mode: "fast" | "precise";
        }) => Promise<{ recording: RecordedVideo; actualStartTime: number }>;
        createF10Clips: (request: { recordingId: string }) => Promise<{
          total: number;
          created: number;
          alreadyExisting: number;
          failures: Array<{ chapterStartMs: number; error: string }>;
        }>;
        renameRecording: (request: { recordingId: string; name: string }) => Promise<RecordedVideo>;
        reprocessName: (request: { recordingId: string }) => Promise<RecordedVideo>;
        addGameChapters: (request: {
          recordingId: string;
        }) => Promise<{ added: number; skipped: string[]; backupPath: string | null }>;
        openYouTubeStudio: (request: { recordingId: string; title?: string }) => Promise<void>;
        getYouTubeUploadStatus: (request: { destination: "sets" | "combos" }) => Promise<{
          configured: boolean;
          connected: boolean;
          uploading: boolean;
        }>;
        connectYouTube: (request: { destination: "sets" | "combos" }) => Promise<{
          configured: boolean;
          connected: boolean;
          uploading: boolean;
        }>;
        disconnectYouTube: (request: { destination: "sets" | "combos" }) => Promise<{
          configured: boolean;
          connected: boolean;
          uploading: boolean;
        }>;
        uploadToYouTube: (request: {
          destination: "sets" | "combos";
          recordingId: string;
          title: string;
          description: string;
          tags: string[];
          privacyStatus: "private" | "unlisted" | "public";
          publishAt?: string;
          madeForKids: boolean;
        }) => Promise<{ videoId: string; url: string }>;
        cancelYouTubeUpload: (request: { recordingId: string }) => Promise<void>;
        dismissYouTubeUploadError: (request: { recordingId: string }) => Promise<void>;
        acknowledgeYouTubeUpload: (request: { recordingId: string; url: string }) => Promise<void>;
        openYouTubeTerms: () => Promise<void>;
        openYouTubeUrl: (request: { url: string }) => Promise<void>;
        getYouTubeReplacementInfo: (request: {
          recordingId: string;
        }) => Promise<{ durationMs: number; hasLocalVideo: boolean }>;
        setYouTubeLink: (request: {
          recordingId: string;
          url: string | null;
          youtubeDurationSeconds?: number;
          keepLocalVideo?: boolean;
        }) => Promise<RecordedVideo>;
        openYouTubeVideo: (request: { recordingId: string }) => Promise<void>;
        setTags: (request: { recordingId: string; tags: RecordingTags }) => Promise<RecordedVideo>;
        saveAnalysis: (request: {
          recordingId: string;
          analysis: RecordingAnalysis;
        }) => Promise<RecordedVideo>;
        saveFramebarSequence: (request: {
          recordingId: string;
          sequence: import("./recording-analysis-types").RecordingFramebarSequence;
        }) => Promise<RecordedVideo>;
        reviewFramebarSequence: (request: {
          recordingId: string;
          sequenceId: string;
          action: "approve" | "reject";
        }) => Promise<RecordedVideo>;
        setMoveEvidence: (request: {
          recordingId: string;
          action: "accept" | "archive";
          reason?: string;
        }) => Promise<RecordedVideo>;
        reviewCapture: (request: {
          recordingId: string;
          action: "approve" | "reject";
        }) => Promise<RecordedVideo | { id: string }>;
        deleteRecording: (request: { recordingId: string }) => Promise<{ id: string }>;
        replaceClipParents: (
          pairs: Array<{
            clipId: string;
            parentId: string;
            clipModifiedAt: number;
            parentModifiedAt: number;
          }>,
        ) => Promise<{
          replacements: Array<{ parentId: string; clipId: string; clipName: string }>;
          backupPath: string | null;
        }>;
        deletePendingMove: (request: { recordingId: string }) => Promise<{ id: string }>;
        deleteMoveTake: (request: { recordingId: string }) => Promise<{ id: string }>;
        startDrag: (request: { recordingId: string; recordingIds?: string[] }) => void;
        onDragFinished: (listener: () => void) => () => void;
      };
      catalogPublisher: {
        getGuidePublication: (
          id: string,
          interactive?: boolean,
        ) => Promise<import("./guide-publication").GuidePublication>;
        selectGuideVideo: () => Promise<{ id: string; fileName: string } | null>;
        publishTech: (request: {
          type: "section" | "tech" | "note" | "note-section" | "player";
          item: Record<string, unknown>;
          expectedRevision?: number;
        }) => Promise<
          | { cancelled: true }
          | {
              cancelled: false;
              pending: true;
              jobId: string;
              id?: never;
              revision?: never;
              videos?: never;
            }
          | {
              cancelled: false;
              pending?: false;
              id: string;
              revision: number;
              videos?: Array<{ title: string; description: string; url: string }>;
            }
        >;
        unpublishPlayer: (request: {
          id: string;
          expectedRevision: number;
        }) => Promise<{ cancelled: true } | { cancelled: false; id: string; revision: number }>;
        publishCombo: (
          request: import("./publish-combo-draft").PublishComboDraft,
        ) => Promise<{ cancelled: true } | { cancelled: false; id: string; revision: number }>;
        unpublishCombo: (request: {
          id: string;
          expectedRevision: number;
        }) => Promise<{ cancelled: true } | { cancelled: false; id: string; revision: number }>;
        isOwner: () => Promise<boolean>;
      };
      videoLibrary: {
        list: () => Promise<import("./video-selection").LocalVideo[]>;
        chooseMp4: () => Promise<import("./video-selection").LocalVideo | null>;
        fromRecording: (id: string) => Promise<import("./video-selection").LocalVideo>;
      };
      guideVideo: {
        startRecording: (title?: string) => Promise<{ sessionId: string }>;
        stopRecording: (sessionId: string) => Promise<void>;
        export: (request: {
          title: string;
          clips: Array<{ id: string; title?: string; caption: string }>;
        }) => Promise<import("./video-selection").LocalVideo>;
      };
      catalogBackend: {
        get: () => Promise<{ mode: "local" | "hosted"; origin: string }>;
        set: (mode: "local" | "hosted") => Promise<{ mode: "local" | "hosted"; origin: string }>;
      };
      comboCandidates: {
        uploadAccess: () => Promise<boolean | null>;
        requestUploadAccess: () => Promise<{ sent: boolean; alreadyRequested: boolean }>;
        submit: (request: {
          recordingId: string;
          combo: import("./combo-candidates").CandidateCombo;
          originCandidateId?: string;
          inputFacing?: "right" | "left";
        }) => Promise<{ id: string; processedInputIncluded: boolean }>;
        onUploadProgress: (
          listener: (progress: { uploadedBytes: number; totalBytes: number }) => void,
        ) => () => void;
        list: (request?: {
          interactive?: boolean;
        }) => Promise<import("./combo-candidates").ComboCandidate[]>;
        approve: (request: { id: string }) => Promise<import("./combo-candidates").ComboCandidate>;
        edit: (request: {
          id: string;
          combo: import("./combo-candidates").CandidateCombo;
          updatedAt: string;
        }) => Promise<import("./combo-candidates").ComboCandidate>;
        reject: (request: {
          id: string;
          reason: string;
        }) => Promise<import("./combo-candidates").ComboCandidate>;
        markUploaded: (request: {
          id: string;
          youtubeUrl: string;
        }) => Promise<import("./combo-candidates").ComboCandidate>;
        removeUploaded: (request: { id: string }) => Promise<{ id: string; deleted: true }>;
        download: (request: { id: string; fileSize: number }) => Promise<string>;
      };
      artwork: {
        getStatus: () => Promise<{ ready: boolean; missing: string[] }>;
        extract: (request?: { missingOnly: boolean }) => Promise<{
          savedPortraits: number;
          savedUiArtwork: number;
          flowIconImported: boolean;
          pipsIconImported: boolean;
        }>;
        browseMatches: (request: { filenameContains: string }) => Promise<{
          cancelled: boolean;
          folderPath: string | null;
          decoded: number;
          skipped: number;
        }>;
        cancel: (request: { runId: string }) => Promise<{ cancelled: boolean }>;
        onProgress: (
          listener: (progress: {
            runId: string;
            stage: string;
            message: string;
            current: number | null;
            total: number | null;
          }) => void,
        ) => () => void;
      };
      moveCatalog: {
        load: () => Promise<{
          catalog: MoveCatalog;
          path: string;
          recoveredFromBackup: boolean;
        }>;
        knownVariants: () => Promise<KnownMoveCaptureVariant[]>;
        save: (request: { catalog: MoveCatalog; expectedRevision: number }) => Promise<{
          catalog: MoveCatalog;
          path: string;
          recoveredFromBackup: boolean;
        }>;
      };
      moveCapture: {
        getState: () => Promise<MoveCaptureState>;
        arm: (request: {
          characterId: string;
          moveId: string;
          moveInput: string;
          isStance: boolean;
          isCharged: boolean;
          outcome: MoveTakeOutcome;
        }) => Promise<MoveCaptureState>;
        disarm: () => Promise<MoveCaptureState>;
        automaticStart: (request: {
          variantId: string;
          moves: Array<{ id: string; input: string }>;
          facing: "Right" | "Left";
          outcome: MoveTakeOutcome;
          chargeHoldMs: number;
        }) => Promise<AutomaticMoveRunState>;
        automaticStatus: () => Promise<AutomaticMoveRunState>;
        automaticPause: () => Promise<AutomaticMoveRunState>;
        automaticResume: () => Promise<AutomaticMoveRunState>;
        automaticCancel: () => Promise<AutomaticMoveRunState>;
        onAutomaticState: (listener: (state: AutomaticMoveRunState) => void) => () => void;
        onState: (listener: (state: MoveCaptureState) => void) => () => void;
      };
      devBlackout: {
        status: () => Promise<DevBlackoutStatus>;
        start: (request: { testedCharacter: string }) => Promise<DevBlackoutStatus>;
        restore: () => Promise<DevBlackoutStatus>;
      };
    };
  }
}

type CaptureState = {
  hotkey: string;
  hotkeyRegistered: boolean;
  lastAction: "started" | "stopped" | null;
  error: string | null;
  chapterHotkey: string;
  chapterHotkeyRegistered: boolean;
  chapterLastAddedAt: string | null;
  chapterError: string | null;
  autoGameChapters: boolean;
  autoClipManualChapters: boolean;
};

type RecordingWorkItem = {
  id: string;
  title: string;
  fileName: string;
  detail: string;
  completed?: number;
  total?: number;
  kind?: "youtube-upload";
  destination?: "sets" | "combos";
  phase?: "queued" | "uploading" | "failed" | "ready";
  recordingId?: string;
  url?: string;
};

function expiredYouTubeConnection(work: RecordingWorkItem): work is RecordingWorkItem & {
  destination: "sets" | "combos";
} {
  return (
    work.kind === "youtube-upload" &&
    work.phase === "failed" &&
    (work.destination === "sets" || work.destination === "combos") &&
    work.detail.includes("YouTube connection expired or was revoked")
  );
}

type UpdateStatus = {
  state: "checking" | "available" | "downloading" | "downloaded" | "not-available" | "error";
  version?: string;
  percent?: number;
};

function MatchHistoryFilters({
  onImportReplays,
  replayImportBusy,
  dateFrom,
  dateTo,
  availableDateFrom,
  availableDateTo,
  invalidDateRange,
  onDateFromChange,
  onDateToChange,
  onDateRangeChange,
  rankedOnly,
  onRankedOnlyChange,
  rankAffectingOnly,
  onRankAffectingOnlyChange,
  showMmrInUnrankedGames,
  onShowMmrInUnrankedGamesChange,
}: {
  onImportReplays?: () => void;
  replayImportBusy: boolean;
  dateFrom: string;
  dateTo: string;
  availableDateFrom: string;
  availableDateTo: string;
  invalidDateRange: boolean;
  onDateFromChange: (value: string) => void;
  onDateToChange: (value: string) => void;
  onDateRangeChange: (from: string, to: string) => void;
  rankedOnly: boolean;
  onRankedOnlyChange: (value: boolean) => void;
  rankAffectingOnly: boolean;
  onRankAffectingOnlyChange: (value: boolean) => void;
  showMmrInUnrankedGames: boolean;
  onShowMmrInUnrankedGamesChange: (value: boolean) => void;
}) {
  const firstAvailableDay = dateKeyToDayIndex(availableDateFrom);
  const lastAvailableDay = dateKeyToDayIndex(availableDateTo);
  const selectedFromDay = dateKeyToDayIndex(dateFrom);
  const selectedToDay = dateKeyToDayIndex(dateTo);
  const sliderMin = Math.min(
    firstAvailableDay ?? 0,
    selectedFromDay ?? firstAvailableDay ?? 0,
    selectedToDay ?? firstAvailableDay ?? 0,
  );
  const sliderMax = Math.max(
    lastAvailableDay ?? 0,
    selectedFromDay ?? lastAvailableDay ?? 0,
    selectedToDay ?? lastAvailableDay ?? 0,
  );
  const sliderValues: [number, number] = [
    selectedFromDay ?? firstAvailableDay ?? 0,
    selectedToDay ?? lastAvailableDay ?? 0,
  ];
  const [draggedValues, setDraggedValues] = useState<[number, number] | null>(null);
  useEffect(() => setDraggedValues(null), [dateFrom, dateTo, availableDateFrom, availableDateTo]);
  return (
    <Paper
      variant="outlined"
      sx={{ p: 1, width: "fit-content", maxWidth: "100%", textAlign: "left" }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          flexWrap: "wrap",
          columnGap: 1.5,
          rowGap: 0.5,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 0.75 }}>
            <TextField
              label="From"
              type="date"
              size="small"
              value={dateFrom}
              onChange={(event) => onDateFromChange(event.target.value)}
              error={invalidDateRange}
              slotProps={{ inputLabel: { shrink: true } }}
              sx={{ width: 160, maxWidth: "100%" }}
            />
            <Typography variant="body2" color="text.secondary">
              –
            </Typography>
            <TextField
              label="To"
              type="date"
              size="small"
              value={dateTo}
              onChange={(event) => onDateToChange(event.target.value)}
              error={invalidDateRange}
              slotProps={{ inputLabel: { shrink: true } }}
              sx={{ width: 160, maxWidth: "100%" }}
            />
          </Box>
          {firstAvailableDay !== null && lastAvailableDay !== null && (
            <Box sx={{ px: 1.5, pt: 0.5 }}>
              <Slider
                value={draggedValues ?? sliderValues}
                min={sliderMin}
                max={sliderMax}
                step={1}
                disableSwap
                disabled={invalidDateRange || sliderMin === sliderMax}
                getAriaLabel={(index) => (index === 0 ? "Start date" : "End date")}
                valueLabelDisplay="auto"
                valueLabelFormat={dayIndexToDateKey}
                onChange={(_, value) => {
                  if (Array.isArray(value)) setDraggedValues([value[0], value[1]]);
                }}
                onChangeCommitted={(_, value) => {
                  setDraggedValues(null);
                  if (Array.isArray(value)) {
                    onDateRangeChange(dayIndexToDateKey(value[0]), dayIndexToDateKey(value[1]));
                  }
                }}
              />
            </Box>
          )}
        </Box>
        {onImportReplays && (
          <Button
            size="small"
            variant="outlined"
            disabled={replayImportBusy}
            onClick={onImportReplays}
          >
            Import replays
          </Button>
        )}
        <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 1 }}>
          <FormControlLabel
            sx={{ m: 0 }}
            control={
              <Checkbox
                size="small"
                checked={rankedOnly}
                onChange={(event) => onRankedOnlyChange(event.target.checked)}
              />
            }
            label="Ranked only"
          />
          <FormControlLabel
            sx={{ m: 0 }}
            control={
              <Checkbox
                size="small"
                checked={rankAffectingOnly}
                disabled={!rankedOnly}
                onChange={(event) => onRankAffectingOnlyChange(event.target.checked)}
              />
            }
            label="Games which affect rank only"
          />
          <FormControlLabel
            sx={{ m: 0 }}
            control={
              <Checkbox
                size="small"
                checked={showMmrInUnrankedGames}
                onChange={(event) => onShowMmrInUnrankedGamesChange(event.target.checked)}
              />
            }
            label="Show MMR in unranked games"
          />
        </Box>
      </Box>
    </Paper>
  );
}

const root = document.getElementById("app");

const agGridModules = [AllCommunityModule];
const darkTheme = createTheme({
  palette: {
    mode: "dark",
    background: { default: "#121318", paper: "#1d2028" },
    primary: { main: "#90caf9" },
  },
});

function getLocalDateKey(timestamp: string | null) {
  if (!timestamp) return null;
  const date = new Date(timestamp.replace(" ", "T"));
  if (Number.isNaN(date.getTime())) return null;
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((value, index) => (index === 0 ? String(value) : String(value).padStart(2, "0")))
    .join("-");
}

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;
const showMmrInUnrankedGamesStorageKey = "labatar-show-mmr-in-unranked-games-v1";

function dateKeyToDayIndex(dateKey: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
  const timestamp = Date.parse(`${dateKey}T00:00:00Z`);
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== dateKey) {
    return null;
  }
  return timestamp / MILLISECONDS_PER_DAY;
}

function dayIndexToDateKey(dayIndex: number) {
  return new Date(Math.round(dayIndex) * MILLISECONDS_PER_DAY).toISOString().slice(0, 10);
}

function getReplayDateRange(games: ReplayRow[]) {
  const dates = games
    .map((game) => getLocalDateKey(game.timestamp))
    .filter((date): date is string => Boolean(date))
    .sort();
  return { from: dates[0] ?? "", to: dates.at(-1) ?? "" };
}

function isRankedReplay(game: ReplayRow) {
  return game.ratings?.mode.trim().toLowerCase() === "ranked";
}

function affectsRank(game: ReplayRow) {
  return game.ratings?.affectsRank !== false;
}

const REPLAY_AUTO_SCAN_INTERVAL_MS = 10 * 60 * 1000;

function getPlayerCounts(games: ReplayRow[]) {
  const counts: Record<string, number> = {};
  for (const game of games) {
    counts[game.player1] = (counts[game.player1] ?? 0) + 1;
    counts[game.player2] = (counts[game.player2] ?? 0) + 1;
  }
  return counts;
}

function SummaryCard({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <Card variant="outlined">
      <CardContent sx={{ py: 1.25, "&:last-child": { pb: 1.25 } }}>
        <Typography variant="caption" color="text.secondary">
          {label}
        </Typography>
        <Typography variant="h5" sx={{ lineHeight: 1.2 }}>
          {value}
        </Typography>
        {detail && (
          <Typography variant="caption" color="text.secondary">
            {detail}
          </Typography>
        )}
      </CardContent>
    </Card>
  );
}

function UpdateStatusBanner({
  status,
  onClose,
}: {
  status: UpdateStatus | null;
  onClose: () => void;
}) {
  if (!status) return null;

  const isDownloading = status.state === "downloading";
  const percent = Math.max(0, Math.min(100, status.percent ?? 0));
  const message = {
    checking: "Checking for updates…",
    available: `Update${status.version ? ` v${status.version}` : ""} is available.`,
    downloading: `Downloading update${status.percent == null ? "…" : ` (${Math.round(status.percent)}%)`}…`,
    downloaded: "Update downloaded and ready to install.",
    "not-available": "Labatar is up to date.",
    error: "Labatar could not check for updates.",
  }[status.state];
  const severity =
    status.state === "error" ? "error" : status.state === "not-available" ? "success" : "info";

  return (
    <Alert severity={severity} onClose={onClose} sx={{ mb: 2 }}>
      <Typography variant="body2">{message}</Typography>
      {isDownloading && (
        <LinearProgress
          variant={status.percent == null ? "indeterminate" : "determinate"}
          value={percent}
          sx={{ mt: 1, minWidth: 240 }}
        />
      )}
    </Alert>
  );
}

type ReplayScanSnapshot = {
  games: ReplayRow[];
  playerCounts: Record<string, number>;
  duplicateCount: number;
  revision: string | null;
};

type ReplayScanProgress = {
  completed: number;
  total: number;
  phase: "logs" | "scanning";
};

function ReplayAnalysis({
  active,
  showGrid,
  onImportReplays,
  replayImportBusy,
  recordingsRefreshToken,
  gameFolder,
  gameFolderRefreshToken,
  onScanError,
  onReplaysChanged,
  onReplayUserChange,
}: {
  active: boolean;
  showGrid: boolean;
  onImportReplays?: () => void;
  replayImportBusy: boolean;
  recordingsRefreshToken: number;
  gameFolder: string | null;
  gameFolderRefreshToken: number;
  onScanError: (message: string | null) => void;
  onReplaysChanged: () => void;
  onReplayUserChange: (user: ReplayUser | null) => void;
}) {
  const [games, setGames] = useState<ReplayRow[]>([]);
  const [replayFolder, setReplayFolder] = useState<string | null>(null);
  const [overridePlayer, setOverridePlayer] = useState<string | null>(null);
  const [rankedOnly, setRankedOnly] = useState(false);
  const [rankAffectingOnly, setRankAffectingOnly] = useState(false);
  const [showMmrInUnrankedGames, setShowMmrInUnrankedGames] = useState(
    () => localStorage.getItem(showMmrInUnrankedGamesStorageKey) === "true",
  );
  const [scanLoading, setScanLoading] = useState(false);
  const [focusRefreshToken, setFocusRefreshToken] = useState(0);
  const lastScanRequest = useRef<{ folder: string; refreshToken: number; at: number } | null>(null);
  const [scanProgress, setScanProgress] = useState<ReplayScanProgress>({
    completed: 0,
    total: 0,
    phase: "scanning",
  });
  const [analysisSummary, setAnalysisSummary] = useState<AnalysisSummary>({
    games: 0,
    sessions: 0,
    wins: 0,
    losses: 0,
    opponents: 0,
    winRate: 0,
  });
  useEffect(() => {
    if (!active) return;
    const refreshOnFocus = () => {
      const lastScan = lastScanRequest.current;
      if (
        !gameFolder ||
        (lastScan?.folder === gameFolder && Date.now() - lastScan.at < REPLAY_AUTO_SCAN_INTERVAL_MS)
      ) {
        return;
      }
      setFocusRefreshToken((current) => current + 1);
    };
    window.addEventListener("focus", refreshOnFocus);
    return () => window.removeEventListener("focus", refreshOnFocus);
  }, [active, gameFolder]);
  const [isGridPending, startGridTransition] = useTransition();
  const loadedScan = useRef<{ folder: string; revision: string | null } | null>(null);
  const onData = useCallback((nextGames: ReplayRow[], folder: string, revision: string | null) => {
    const folderChanged = loadedScan.current?.folder !== folder;
    loadedScan.current = { folder, revision };
    startGridTransition(() => {
      setGames((currentGames) => {
        if (folderChanged) return nextGames;
        const previousById = new Map(currentGames.map((game) => [game.id, game]));
        const stableGames = nextGames.map((game) => {
          const previous = previousById.get(game.id);
          return previous && JSON.stringify(previous) === JSON.stringify(game) ? previous : game;
        });
        return stableGames.length === currentGames.length &&
          stableGames.every((game, index) => game === currentGames[index])
          ? currentGames
          : stableGames;
      });
      setReplayFolder(folder);
      if (folderChanged) setOverridePlayer(null);
    });
  }, []);
  useEffect(() => {
    const replays = window.electronAPI?.replays;
    let current = true;
    if (!replays || !gameFolder) {
      onData([], "", null);
      setScanLoading(false);
      onScanError(null);
      return;
    }
    const previousScan = lastScanRequest.current;
    if (
      previousScan?.folder === gameFolder &&
      previousScan.refreshToken === gameFolderRefreshToken &&
      Date.now() - previousScan.at < REPLAY_AUTO_SCAN_INTERVAL_MS
    ) {
      return;
    }
    const scanRequest = {
      folder: gameFolder,
      refreshToken: gameFolderRefreshToken,
      at: Date.now(),
    };
    lastScanRequest.current = scanRequest;
    if (loadedScan.current?.folder && loadedScan.current.folder !== gameFolder) {
      onData([], "", null);
    }
    let scanFinished = false;
    const requestId = crypto.randomUUID();
    setScanLoading(false);
    setScanProgress({ completed: 0, total: 0, phase: "scanning" });
    onScanError(null);
    const progressTimer = window.setTimeout(() => setScanLoading(true), 300);
    const unsubscribe = replays.onScanProgress((nextProgress) => {
      if (current && nextProgress.requestId === requestId) setScanProgress(nextProgress);
    });
    const refresh = async () => {
      try {
        if (loadedScan.current?.folder !== gameFolder) {
          const cached = await replays.getCachedScan(gameFolder).catch(() => null);
          if (!current) return;
          if (cached) onData(cached.games, gameFolder, cached.revision);
        }
        const result = await replays.scanFolder(gameFolder, {
          knownRevision: loadedScan.current?.revision ?? null,
          requestId,
        });
        if (current && result) onData(result.games, gameFolder, result.revision);
      } catch (error) {
        if (current) onScanError(error instanceof Error ? error.message : String(error));
      } finally {
        if (current) {
          scanFinished = true;
          scanRequest.at = Date.now();
          window.clearTimeout(progressTimer);
          setScanLoading(false);
        }
      }
    };
    void refresh();
    return () => {
      current = false;
      window.clearTimeout(progressTimer);
      unsubscribe();
      if (!scanFinished && lastScanRequest.current === scanRequest) lastScanRequest.current = null;
    };
  }, [gameFolder, gameFolderRefreshToken, focusRefreshToken, onData, onScanError]);
  const groupedGames = useMemo(() => groupReplayPlayersBySteamId(games), [games]);
  const replayUser = useMemo(
    () => (replayFolder === gameFolder ? inferReplayUser(games, groupedGames) : null),
    [gameFolder, games, groupedGames, replayFolder],
  );
  useEffect(() => onReplayUserChange(replayUser), [replayUser, onReplayUserChange]);
  const resolvedPlayerOverride = useMemo(
    () => resolveGroupedPlayerSelection(overridePlayer, groupedGames),
    [overridePlayer, groupedGames],
  );
  const deferredGames = useDeferredValue(groupedGames);
  const isGridStale = deferredGames !== groupedGames;
  const isPreparingGrid = isGridPending || isGridStale;
  const modeFilteredGames = useMemo(() => {
    const modeGames = rankedOnly ? deferredGames.filter(isRankedReplay) : deferredGames;
    return rankedOnly && rankAffectingOnly ? modeGames.filter(affectsRank) : modeGames;
  }, [deferredGames, rankedOnly, rankAffectingOnly]);
  const visiblePlayerCounts = useMemo(
    () => getPlayerCounts(modeFilteredGames),
    [modeFilteredGames],
  );
  const automaticPlayer =
    replayUser?.key ??
    Object.entries(visiblePlayerCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ??
    null;
  const playerOfInterest = resolvedPlayerOverride ?? automaticPlayer;
  const relevantGames = useMemo(
    () =>
      modeFilteredGames.filter(
        (game) => game.player1 === playerOfInterest || game.player2 === playerOfInterest,
      ),
    [modeFilteredGames, playerOfInterest],
  );

  const onPlayerOverride = (nextPlayer: string | null) => {
    startGridTransition(() => {
      setOverridePlayer(nextPlayer);
    });
  };
  const replayDateRange = useMemo(() => getReplayDateRange(relevantGames), [relevantGames]);
  const [dateFromOverride, setDateFromOverride] = useState<string | null>(null);
  const [dateToOverride, setDateToOverride] = useState<string | null>(null);
  const dateFrom = dateFromOverride ?? replayDateRange.from;
  const dateTo = dateToOverride ?? replayDateRange.to;
  const invalidDateRange = Boolean(dateFrom && dateTo && dateFrom > dateTo);
  const onSummaryChange = useCallback((nextSummary: AnalysisSummary) => {
    setAnalysisSummary(nextSummary);
  }, []);

  if (!showGrid) return null;
  return (
    <Box
      sx={{
        height: "100%",
        minHeight: 700,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "stretch", gap: 1, mb: 1 }}>
        <Box sx={{ flex: "1 1 650px", minWidth: 0 }}>
          <MatchHistoryFilters
            onImportReplays={onImportReplays}
            replayImportBusy={replayImportBusy}
            dateFrom={dateFrom}
            dateTo={dateTo}
            availableDateFrom={replayDateRange.from}
            availableDateTo={replayDateRange.to}
            invalidDateRange={invalidDateRange}
            onDateFromChange={setDateFromOverride}
            onDateToChange={setDateToOverride}
            onDateRangeChange={(from, to) => {
              setDateFromOverride(from);
              setDateToOverride(to);
            }}
            rankedOnly={rankedOnly}
            onRankedOnlyChange={(nextRankedOnly) => {
              setRankedOnly(nextRankedOnly);
              if (!nextRankedOnly) setRankAffectingOnly(false);
              setOverridePlayer(null);
            }}
            rankAffectingOnly={rankAffectingOnly}
            onRankAffectingOnlyChange={setRankAffectingOnly}
            showMmrInUnrankedGames={showMmrInUnrankedGames}
            onShowMmrInUnrankedGamesChange={(value) => {
              localStorage.setItem(showMmrInUnrankedGamesStorageKey, String(value));
              setShowMmrInUnrankedGames(value);
            }}
          />
        </Box>
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
            gap: 1,
            flex: "1 1 430px",
            minWidth: 0,
          }}
        >
          <SummaryCard
            label="Games"
            value={String(analysisSummary.games)}
            detail={`${analysisSummary.sessions} sets`}
          />
          <SummaryCard
            label="Record"
            value={`${analysisSummary.wins}–${analysisSummary.losses}`}
            detail={`${analysisSummary.winRate}% (${analysisSummary.wins + analysisSummary.losses} total)`}
          />
          <SummaryCard label="Opponents" value={String(analysisSummary.opponents)} />
        </Box>
      </Box>
      {scanLoading && (
        <Stack spacing={0.5} sx={{ mt: 1, textAlign: "left" }}>
          <LinearProgress
            variant={scanProgress.total > 0 ? "determinate" : "indeterminate"}
            value={
              scanProgress.total > 0
                ? (scanProgress.completed / scanProgress.total) * 100
                : undefined
            }
          />
          <Typography variant="caption" color="text.secondary">
            {replayFolder === gameFolder
              ? "Checking for replay updates…"
              : scanProgress.phase === "logs"
                ? scanProgress.total > 0
                  ? `Loading rating logs ${scanProgress.completed} of ${scanProgress.total}...`
                  : "Finding rating logs..."
                : scanProgress.total > 0
                  ? `Loading replay ${scanProgress.completed} of ${scanProgress.total}...`
                  : "Finding replay files..."}
          </Typography>
        </Stack>
      )}
      {isPreparingGrid && (
        <Stack spacing={0.5} sx={{ mb: 1, textAlign: "left" }}>
          <LinearProgress />
          <Typography variant="caption" color="text.secondary">
            Preparing replay grid… The current grid remains available while this finishes.
          </Typography>
        </Stack>
      )}
      <AvatarGrid
        rowData={relevantGames}
        replayFolder={replayFolder}
        active={active}
        recordingsRefreshToken={recordingsRefreshToken}
        showMmrInUnrankedGames={showMmrInUnrankedGames}
        playerOfInterest={playerOfInterest}
        playerCounts={visiblePlayerCounts}
        playerOverride={resolvedPlayerOverride}
        onPlayerOverrideChange={onPlayerOverride}
        dateFrom={dateFrom}
        dateTo={dateTo}
        invalidDateRange={invalidDateRange}
        onSummaryChange={onSummaryChange}
        onReplaysChanged={onReplaysChanged}
      />
    </Box>
  );
}

function App() {
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus | null>(null);
  const [recordingsRefreshToken, setRecordingsRefreshToken] = useState(0);
  const [replayUser, setReplayUser] = useState<ReplayUser | null>(null);
  const [recordingWork, setRecordingWork] = useState<RecordingWorkItem[]>([]);
  const [youtubeReconnectWork, setYoutubeReconnectWork] = useState<
    | (RecordingWorkItem & {
        destination: "sets" | "combos";
      })
    | null
  >(null);
  const [youtubeReconnectBusy, setYoutubeReconnectBusy] = useState(false);
  const [youtubeReconnectError, setYoutubeReconnectError] = useState<string | null>(null);
  const shownYouTubeReconnectWork = useRef(new Set<string>());
  const [pendingYouTubeUploads, setPendingYouTubeUploads] = useState(readPendingYouTubeUploads);
  const [collapsedYouTubeCards, setCollapsedYouTubeCards] = useState<Set<string>>(() => new Set());
  const [youtubeReviewRequest, setYoutubeReviewRequest] = useState<{
    recordingId: string;
    url: string;
    requestId: number;
  } | null>(null);
  const youtubeReviewRequestId = useRef(0);
  const [tourView, setTourView] = useState<GettingStartedMenu | GuideMode | null>(() =>
    localStorage.getItem("labatar-getting-started-v1") !== "done" &&
    localStorage.getItem("avatar-app-last-tab-v2") === null &&
    localStorage.getItem("avatar-app-last-tab") === null
      ? "audience"
      : null,
  );
  const [settingsSection, setSettingsSection] = useState<"game" | "artwork" | "obs">("obs");
  const [gameFolderStatus, setGameFolderStatus] = useState<{
    folder: string | null;
    issue: string | null;
  } | null>(null);
  const [gameFolderStatusToken, setGameFolderStatusToken] = useState(0);
  const [gameFolderRefreshToken, setGameFolderRefreshToken] = useState(0);
  const [replayScanError, setReplayScanError] = useState<string | null>(null);
  const [replayDropActive, setReplayDropActive] = useState(false);
  const outboundRecordingDragRef = useRef(false);
  const [replayImportBusy, setReplayImportBusy] = useState(false);
  const [replayImportMessage, setReplayImportMessage] = useState<{
    severity: "success" | "error";
    text: string;
  } | null>(null);
  const [folderPopupDismissed, setFolderPopupDismissed] = useState(false);
  const [artworkStatus, setArtworkStatus] = useState<{
    ready: boolean;
    missing: string[];
  } | null>(null);
  const [artworkStatusError, setArtworkStatusError] = useState(false);
  const [artworkPopupDismissed, setArtworkPopupDismissed] = useState(false);
  const [artworkStatusToken, setArtworkStatusToken] = useState(0);
  const [artworkRevision, setArtworkRevision] = useState(0);
  const autoArtworkAttempts = useRef(new Set<string>());
  const autoArtworkActive = useRef(false);
  const [autoArtworkImporting, setAutoArtworkImporting] = useState(false);
  const [autoArtworkMessage, setAutoArtworkMessage] = useState<string | null>(null);
  const [autoArtworkError, setAutoArtworkError] = useState<string | null>(null);
  const recordingsTabIndex = 1;
  const captureTabIndex = 2;
  const nerdProcessingTabIndex = 3;
  const techTabIndex = 4;
  const combosTabIndex = 6;
  const settingsTabIndex = 7;
  const labbingTabIndex = 9;
  const recordingTabAvailable = Boolean(window.electronAPI?.recordings);
  const labbingApi =
    window.electronAPI?.platform === "win32" ? window.electronAPI.labbing : undefined;
  const labbingAvailable = Boolean(labbingApi);
  const [labbingVisited, setLabbingVisited] = useState(hasVisitedLabbing);
  const [labbingGuideOpen, setLabbingGuideOpen] = useState(false);
  const artworkTabAvailable = Boolean(window.electronAPI?.artwork);
  const tabStorageKey = "avatar-app-last-tab-v2";
  const { state: obsState } = useObsRecording();
  const availableTabIndices = useMemo(
    () => [
      0,
      ...(recordingTabAvailable ? [recordingsTabIndex] : []),
      ...(labbingAvailable ? [labbingTabIndex] : []),
      combosTabIndex,
      settingsTabIndex,
      ...(developerTabsAvailable ? [captureTabIndex, nerdProcessingTabIndex, techTabIndex] : []),
    ],
    [recordingTabAvailable, labbingAvailable, developerTabsAvailable],
  );
  const pageItems: PageRailItem<number>[] = [
    { value: 0, label: "Match history", icon: <FormatListBulletedIcon /> },
    ...(recordingTabAvailable
      ? [{ value: recordingsTabIndex, label: "Recordings", icon: <PlayCircleOutlinedIcon /> }]
      : []),
    { value: combosTabIndex, label: "Characters", icon: <PeopleAltOutlinedIcon /> },
    ...(labbingAvailable
      ? [
          {
            value: labbingTabIndex,
            label: "Labbing",
            icon: <ScienceOutlinedIcon />,
            isNew: !labbingVisited,
          },
        ]
      : []),
    ...(developerTabsAvailable
      ? [
          { value: captureTabIndex, label: "Dev-only capture", icon: <VideocamOutlinedIcon /> },
          { value: nerdProcessingTabIndex, label: "Nerd processing", icon: <TuneIcon /> },
          { value: techTabIndex, label: "Tech editor", icon: <EditNoteIcon /> },
        ]
      : []),
  ];
  const [tab, setTab] = useState(() => {
    const storedTab = localStorage.getItem(tabStorageKey);
    const legacyTab = Number(localStorage.getItem("avatar-app-last-tab"));
    const savedTab = Number(storedTab ?? (legacyTab === 2 ? techTabIndex : legacyTab));
    return availableTabIndices.includes(savedTab) ? savedTab : 0;
  });
  useEffect(() => {
    if (labbingAvailable && tab === labbingTabIndex && !labbingVisited) {
      setLabbingVisited(true);
      setLabbingGuideOpen(true);
    }
  }, [labbingAvailable, labbingVisited, tab]);
  const [mountedTabs, setMountedTabs] = useState(() => ({
    replay: tab === 0,
    recordings: recordingTabAvailable && tab === recordingsTabIndex,
    capture: developerTabsAvailable && tab === captureTabIndex,
    nerdProcessing: developerTabsAvailable && tab === nerdProcessingTabIndex,
    tech: tab === techTabIndex,
    combos: tab === combosTabIndex,
  }));
  const [blackoutStatus, setBlackoutStatus] = useState<DevBlackoutStatus>({
    available: false,
    gameRunning: false,
    active: false,
    busy: false,
    restorePending: false,
    testedCharacter: null,
    error: null,
  });
  const refreshBlackoutStatus = useCallback(async () => {
    const api = window.electronAPI?.devBlackout;
    if (!api) return;
    try {
      setBlackoutStatus(await api.status());
    } catch (error) {
      setBlackoutStatus({
        available: true,
        gameRunning: false,
        active: false,
        busy: false,
        restorePending: false,
        testedCharacter: null,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }, []);
  useEffect(() => {
    if (!developerTabsAvailable) return;
    if (tab !== captureTabIndex) return;
    void refreshBlackoutStatus();
    const timer = window.setInterval(() => void refreshBlackoutStatus(), 4000);
    return () => window.clearInterval(timer);
  }, [tab, captureTabIndex, refreshBlackoutStatus]);
  const changeTab = useCallback(
    (nextTab: number) => {
      if (!availableTabIndices.includes(nextTab)) return;
      setTab(nextTab);
      if (nextTab !== labbingTabIndex) setLabbingGuideOpen(false);
      setMountedTabs((current) => ({
        replay: current.replay || nextTab === 0,
        recordings: recordingTabAvailable && (current.recordings || nextTab === recordingsTabIndex),
        capture: developerTabsAvailable && (current.capture || nextTab === captureTabIndex),
        nerdProcessing:
          developerTabsAvailable && (current.nerdProcessing || nextTab === nerdProcessingTabIndex),
        tech: current.tech || nextTab === techTabIndex,
        combos: current.combos || nextTab === combosTabIndex,
      }));
      localStorage.setItem(tabStorageKey, String(nextTab));
    },
    [availableTabIndices, recordingTabAvailable, developerTabsAvailable],
  );
  const browseSteps: GuideStep[] = [
    {
      section: "Browse characters",
      title: "Pick a character and support",
      instruction:
        "Select a character from the roster, then choose one of their support portraits. The pairing controls which combos and support-specific entries you see.",
      anchor: "combo-pairing",
      destination: "characters",
    },
    {
      section: "Browse characters",
      title: "Find a combo to practice",
      instruction:
        "In Combos, pick a starter (the first move), then select a route. Open its video when available to see the timing. If the pairing has no routes, try another support or starter.",
      anchor: "combo-starters",
      fallbackAnchor: "character-sections",
      fallbackInstruction:
        "Open Combos, pick a starter (the first move), and select a route. The combo details show its notation and any linked video.",
      destination: "characters",
    },
    {
      section: "Browse characters",
      title: "Find guides, setups, and players",
      instruction:
        "Open Guides for character game plans, Tech for specific techniques, Pressure for offensive sequences, or Oki for knockdown setups. Select an entry to read it and watch any linked clips. Open Players to find people to learn from and follow their links.",
      anchor: "character-sections",
      destination: "characters",
    },
  ];
  const contributionSteps: GuideStep[] = [
    {
      section: "Character entries",
      title: "Draft a character entry",
      instruction:
        "Pick a character and support, then open Tech, Pressure, Oki, or Guides. In Tech, add a category and choose Add guide. In the other tabs, use the Add button for that entry type and use Add section if you want to group entries.",
      why: "Save the entry as a local draft. With catalog publishing access, use Publish when it’s ready. To contribute a recorded combo, continue to OBS setup.",
      anchor: "character-sections",
      destination: "characters",
    },
    {
      section: "OBS",
      title: "Connect OBS",
      instruction:
        "In OBS, open Tools > WebSocket Server Settings and enable the server and authentication. Click Show Connect Info to reveal the Server Password, then enter it here, match the port, and click Connect. If this button says Disconnect, you are already connected.",
      why: "Labatar uses the OBS connection to start and stop real MP4 recordings from the app.",
      images: [
        {
          src: obsToolsMenu,
          alt: "OBS Tools menu with WebSocket Server Settings highlighted.",
          caption: "OBS Tools menu",
        },
        {
          src: obsServerSettings,
          alt: "OBS WebSocket Server Settings with Enable WebSocket server and Enable Authentication checked; private connection fields removed.",
          caption: "Server settings · Show Connect Info",
        },
      ],
      anchor: "obs-connect",
      fallbackAnchor: "settings-button",
      fallbackInstruction:
        "Open Settings > OBS. In OBS, Show Connect Info under WebSocket Server Settings reveals the password to enter here before connecting.",
      destination: "obs",
    },
    {
      section: "OBS",
      title: "Apply the recording setup",
      instruction:
        "Click Apply Labatar OBS setup. This prepares the Labatar profile, recording directory, and scenes. Confirm the panel reports 60 fps before recording.",
      why: "The recorded video and controller inputs need a consistent capture setup to stay useful together.",
      anchor: "obs-apply-setup",
      fallbackAnchor: "obs-connect",
      fallbackInstruction:
        "Open Settings and connect OBS first. Apply Labatar OBS setup appears once the connection is ready.",
      destination: "obs",
    },
    {
      section: "Record a combo",
      title: "Choose your pairing",
      instruction:
        "Choose the Character and Support portraits for the combo you are about to play. These choices label the new local combo.",
      anchor: "combo-pairing",
      fallbackAnchor: "combo-record",
      fallbackInstruction: "Open Characters to choose a character and support above Combos.",
      destination: "combos",
    },
    {
      section: "Record a combo",
      title: "Record local combo",
      instruction:
        "Click + Record local combo, then play the combo in game. Labatar records a real OBS video and inputs from the first connected Xbox-compatible controller.",
      why: "This creates a local draft while recording. A saved MP4 is the evidence needed before you can submit it as a candidate.",
      anchor: "combo-record",
      fallbackAnchor: "combo-pairing",
      destination: "combos",
    },
    {
      section: "Record a combo",
      title: "Stop and save",
      instruction:
        "After a good attempt, click Stop combo recording here or press F9. Wait for the MP4 to save and link to the combo. The route fills from its recorded inputs without trimming.",
      anchor: "combo-record",
      destination: "combos",
    },
    {
      section: "Record a combo",
      title: "Review the route",
      instruction:
        "Open the recorded combo and compare its suggested route with the linked video. For extra attempts, select its MP4 in Recordings, choose Create clip or trim recording, set the successful range, and use Precise trim. The linked route updates to match.",
      why: "The suggested route comes from controller presses. It cannot tell whether an attack connected, when you jumped or landed, or whether you switched sides.",
      anchor: "combo-route",
      fallbackAnchor: "combo-record",
      fallbackInstruction:
        "Select your saved combo to review its route. If it is still recording, stop and wait for the MP4 to save.",
      destination: "combos",
    },
    {
      section: "Record a combo",
      title: "Mark jumps and landings",
      instruction:
        "In Recorded inputs below Route, right-click the first airborne move and choose Toggle airborne/grounded from here. That chip and later chips become airborne (j.). Right-click the first grounded move after landing and toggle again.",
      why: "The input processor starts grounded. Each toggle changes the position for that chip and every later chip until the next toggle.",
      anchor: "combo-input-track",
      fallbackAnchor: "combo-route",
      fallbackInstruction:
        "Select a recorded combo with saved controller inputs. Its Recorded inputs section appears below Route; if the inputs are unavailable, use Reprocess clip inputs.",
      destination: "combos",
    },
    {
      section: "Record a combo",
      title: "Correct individual moves",
      instruction:
        "Click a recorded input chip to edit its Track token, join it to the previous move with ~, or set the position after that move. Choose Save and reprocess. Right-click and choose Override direction to fix motions after a side switch. Hide unwanted presses, then use Show hidden inputs to restore any you need.",
      why: "Chip edits update the suggested route while keeping the raw controller capture. Editing the Route field in Edit combo data makes that route manual, so later input processing will not replace it.",
      anchor: "combo-input-track",
      fallbackAnchor: "combo-route",
      fallbackInstruction:
        "Select a recorded combo with saved controller inputs, then use its Recorded inputs section below Route. Use Edit combo data for final details after fixing the input track.",
      destination: "combos",
    },
    {
      section: "Submit a candidate",
      title: "Complete the combo details",
      instruction:
        "Click Edit combo data. Check the corrected route, fill in damage, choose the screen position, then save and close the editor. Keep the saved MP4 linked to this combo.",
      why: "A candidate contains the video and catalog-facing combo details. Personal practice tracking stays on your device.",
      anchor: "combo-edit-data",
      fallbackAnchor: "combo-record",
      fallbackInstruction:
        "Select a recorded local combo to reveal Edit combo data. It needs a linked MP4 before submission.",
      destination: "combos",
    },
    {
      section: "Submit a candidate",
      title: "Upload for review",
      instruction:
        "Click Submit as candidate. Fix any highlighted issues in the editor, then confirm the MP4 and combo details you are sending. If your account needs permission, use Request upload access.",
      why: "Submission sends the real MP4 and catalog-facing fields to a review queue. It does not publish the combo to the public catalog.",
      anchor: "combo-submit-candidate",
      fallbackAnchor: "combo-edit-data",
      fallbackInstruction:
        "Select a local or catalog combo. You’ll need an available local MP4 to submit it.",
      destination: "combos",
    },
    {
      section: "Submit a candidate",
      title: "What happens after upload",
      instruction:
        "Use Upstream candidates to load the review queue, then find your submission under its character, support, and starter. An editor can review the MP4 and details; YouTube upload and public catalog publication happen later as separate steps.",
      why: "A local file path works only on your PC. The queue receives a review copy, then YouTube can provide a shareable video for the public catalog after the combo is verified.",
      anchor: "combo-upstream-candidates",
      fallbackAnchor: "combo-submit-candidate",
      destination: "combos",
    },
  ];
  const tourMode = tourView === "browse" || tourView === "contribute" ? tourView : null;
  const tourMenu = tourView === "audience" || tourView === "consumer" ? tourView : null;
  const guideSteps = { browse: browseSteps, contribute: contributionSteps };
  const [tourStepIndex, setTourStepIndex] = useState(0);
  const closeTour = () => {
    localStorage.setItem("labatar-getting-started-v1", "done");
    setTourView(null);
  };
  const changeTourStep = (mode: GuideMode, index: number) => {
    const step = guideSteps[mode][index];
    if (!step) return;
    setTourStepIndex(index);
    if (step.destination === "obs") {
      setSettingsSection("obs");
      changeTab(settingsTabIndex);
    } else {
      changeTab(combosTabIndex);
    }
  };
  const startTour = (mode: GuideMode) => {
    setLabbingGuideOpen(false);
    setTourView(mode);
    changeTourStep(mode, 0);
  };
  const openConsumerGuide = () => {
    if (labbingAvailable) {
      setLabbingGuideOpen(false);
      setTourView("consumer");
    } else {
      startTour("browse");
    }
  };
  const finishReplayImport = ({ importedCount }: { importedCount: number }) => {
    setReplayImportMessage({
      severity: "success",
      text: `Imported ${importedCount} replay${importedCount === 1 ? "" : "s"} into Match history.`,
    });
    changeTab(0);
    setGameFolderRefreshToken((current) => current + 1);
  };
  const chooseReplayImport = async () => {
    if (replayImportBusy) return;
    setReplayImportBusy(true);
    setReplayImportMessage(null);
    try {
      const result = await window.electronAPI?.replays.chooseImport();
      if (result) finishReplayImport(result);
    } catch (error) {
      setReplayImportMessage({
        severity: "error",
        text: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setReplayImportBusy(false);
    }
  };
  useEffect(() => {
    const importDropped = window.electronAPI?.replays.importDropped;
    const importLink = developerTabsAvailable ? window.electronAPI?.replays.importLink : undefined;
    if (!importDropped) return;
    const hasFiles = (event: DragEvent) => {
      const transfer = event.dataTransfer;
      return Boolean(
        transfer &&
        (Array.from(transfer.types).includes("Files") ||
          Array.from(transfer.items).some((item) => item.kind === "file") ||
          transfer.files.length > 0),
      );
    };
    const hasLink = (event: DragEvent) => {
      if (!importLink) return false;
      const types = Array.from(event.dataTransfer?.types ?? []);
      return types.some((type) => ["text/uri-list", "text/plain", "text/html"].includes(type));
    };
    const isEditable = (target: EventTarget | null) =>
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      (target instanceof HTMLElement && target.isContentEditable);
    const droppedLink = (transfer: DataTransfer) => {
      const uriList = transfer
        .getData("text/uri-list")
        .split(/\r?\n/)
        .find((line) => line && !line.startsWith("#"));
      const plain = transfer.getData("text/plain").trim();
      const html = transfer.getData("text/html");
      const htmlLink = html
        ? new DOMParser()
            .parseFromString(html, "text/html")
            .querySelector("a[href]")
            ?.getAttribute("href")
        : null;
      const candidates = [uriList, plain, htmlLink].filter((value): value is string =>
        Boolean(value),
      );
      return (
        candidates.find((value) => value.startsWith("https://cdn.discordapp.com/attachments/")) ??
        candidates[0] ??
        ""
      );
    };
    const beginImport = (request: () => Promise<{ importedCount: number }>) => {
      if (replayImportBusy) return;
      setReplayImportBusy(true);
      setReplayImportMessage(null);
      void Promise.resolve()
        .then(request)
        .then(finishReplayImport)
        .catch((error) => {
          setReplayImportMessage({
            severity: "error",
            text: error instanceof Error ? error.message : String(error),
          });
        })
        .finally(() => setReplayImportBusy(false));
    };
    let hideDropOverlay: number | null = null;
    const finishOutboundDrag = () => {
      outboundRecordingDragRef.current = false;
    };
    const onDragStart = (event: DragEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest('[draggable="true"]')) return;
      outboundRecordingDragRef.current = true;
      if (hideDropOverlay !== null) window.clearTimeout(hideDropOverlay);
      setReplayDropActive(false);
    };
    const showDropOverlay = () => {
      setReplayDropActive(true);
      if (hideDropOverlay !== null) window.clearTimeout(hideDropOverlay);
      hideDropOverlay = window.setTimeout(() => setReplayDropActive(false), 800);
    };
    const onDragEnter = (event: DragEvent) => {
      if (outboundRecordingDragRef.current) return;
      if (hasFiles(event) || (hasLink(event) && !isEditable(event.target))) showDropOverlay();
    };
    const onDragOver = (event: DragEvent) => {
      if (outboundRecordingDragRef.current) {
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = "none";
        return;
      }
      if (!hasFiles(event) && !(hasLink(event) && !isEditable(event.target))) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
      showDropOverlay();
    };
    const onDrop = (event: DragEvent) => {
      if (outboundRecordingDragRef.current) {
        event.preventDefault();
        event.stopPropagation();
        finishOutboundDrag();
        return;
      }
      if (!hasFiles(event) && !hasLink(event)) return;
      event.preventDefault();
      event.stopPropagation();
      if (hideDropOverlay !== null) window.clearTimeout(hideDropOverlay);
      setReplayDropActive(false);
      const transfer = event.dataTransfer;
      if (!transfer) return;
      const link = droppedLink(transfer);
      if (
        link &&
        importLink &&
        (link.startsWith("https://cdn.discordapp.com/attachments/") || transfer.files.length === 0)
      ) {
        beginImport(() => importLink(link));
      } else if (transfer.files.length > 0) {
        const files = [...transfer.files];
        beginImport(() => importDropped(files));
      } else {
        setReplayImportMessage({
          severity: "error",
          text: "No files were available in the drop.",
        });
      }
    };
    const onPaste = (event: ClipboardEvent) => {
      if (isEditable(event.target) || !importLink) return;
      const link = event.clipboardData?.getData("text/plain").trim() ?? "";
      if (!link.startsWith("https://cdn.discordapp.com/attachments/")) return;
      event.preventDefault();
      beginImport(() => importLink(link));
    };
    const removeDragFinished = window.electronAPI?.recordings?.onDragFinished?.(finishOutboundDrag);
    document.addEventListener("dragstart", onDragStart, true);
    document.addEventListener("dragend", finishOutboundDrag, true);
    document.addEventListener("dragenter", onDragEnter, true);
    document.addEventListener("dragover", onDragOver, true);
    document.addEventListener("drop", onDrop, true);
    document.addEventListener("paste", onPaste, true);
    return () => {
      if (hideDropOverlay !== null) window.clearTimeout(hideDropOverlay);
      removeDragFinished?.();
      document.removeEventListener("dragstart", onDragStart, true);
      document.removeEventListener("dragend", finishOutboundDrag, true);
      document.removeEventListener("dragenter", onDragEnter, true);
      document.removeEventListener("dragover", onDragOver, true);
      document.removeEventListener("drop", onDrop, true);
      document.removeEventListener("paste", onPaste, true);
    };
  }, [replayImportBusy]);
  const refreshRecordings = useCallback(() => {
    setRecordingsRefreshToken((current) => current + 1);
  }, []);
  const refreshReplaysAndRecordings = useCallback(() => {
    setGameFolderRefreshToken((current) => current + 1);
    refreshRecordings();
  }, [refreshRecordings]);

  useEffect(() => {
    const replays = window.electronAPI?.replays;
    if (!replays) return;
    let active = true;
    void replays
      .getGameFolderStatus()
      .then((status) => {
        if (active) setGameFolderStatus(status);
      })
      .catch((error) => {
        if (active) {
          setGameFolderStatus({
            folder: null,
            issue: `Could not check the game folder: ${error instanceof Error ? error.message : String(error)}`,
          });
        }
      });
    return () => {
      active = false;
    };
  }, [gameFolderStatusToken]);

  useEffect(() => {
    const artwork = window.electronAPI?.artwork;
    if (!artwork) return;
    let active = true;
    void artwork
      .getStatus()
      .then((status) => {
        if (active) {
          setArtworkStatus(status);
          setArtworkStatusError(false);
        }
      })
      .catch(() => {
        if (active) {
          setArtworkStatus(null);
          setArtworkStatusError(true);
        }
      });
    return () => {
      active = false;
    };
  }, [artworkStatusToken]);

  useEffect(() => {
    const refresh = () => {
      setGameFolderStatusToken((current) => current + 1);
      setArtworkStatusToken((current) => current + 1);
    };
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);

  useEffect(() => setFolderPopupDismissed(false), [gameFolderStatus?.issue, replayScanError]);
  const missingArtworkKey = artworkStatus?.missing.join("|") ?? "";
  useEffect(() => setArtworkPopupDismissed(false), [missingArtworkKey]);

  const openSettings = (section: "game" | "artwork" | "obs") => {
    setSettingsSection(section);
    changeTab(settingsTabIndex);
  };

  const chooseGameFolder = async () => {
    try {
      const selected = await window.electronAPI?.replays.selectFolder();
      if (!selected) return;
      setGameFolderStatus({ folder: selected, issue: null });
      setReplayScanError(null);
      setFolderPopupDismissed(false);
      setGameFolderRefreshToken((current) => current + 1);
      setGameFolderStatusToken((current) => current + 1);
    } catch (error) {
      setGameFolderStatus({
        folder: gameFolderStatus?.folder ?? null,
        issue: `Could not choose the game folder: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  };

  const artworkImported = useCallback(() => {
    window.dispatchEvent(new Event("labatar-artwork-imported"));
    setArtworkStatusToken((current) => current + 1);
    setArtworkRevision((current) => current + 1);
    setArtworkPopupDismissed(false);
    refreshRecordings();
  }, [refreshRecordings]);

  useEffect(() => {
    const artwork = window.electronAPI?.artwork;
    if (!artwork) return;
    return artwork.onProgress((progress) => {
      if (autoArtworkActive.current) setAutoArtworkMessage(progress.message);
    });
  }, []);

  useEffect(() => {
    const artwork = window.electronAPI?.artwork;
    const folder = gameFolderStatus?.folder;
    if (
      !artwork ||
      !folder ||
      gameFolderStatus.issue ||
      autoArtworkActive.current ||
      autoArtworkAttempts.current.has(folder)
    ) {
      return;
    }
    autoArtworkAttempts.current.add(folder);
    autoArtworkActive.current = true;
    setAutoArtworkImporting(true);
    setAutoArtworkError(null);
    void artwork
      .extract({ missingOnly: true })
      .then(({ savedPortraits, savedUiArtwork }) => {
        if (savedPortraits || savedUiArtwork) artworkImported();
      })
      .catch((error) => {
        const message = error instanceof Error ? error.message : String(error);
        if (!message.includes("Artwork extraction cancelled.")) setAutoArtworkError(message);
      })
      .finally(() => {
        autoArtworkActive.current = false;
        setAutoArtworkImporting(false);
        setAutoArtworkMessage(null);
      });
  }, [artworkImported, autoArtworkImporting, gameFolderStatus]);

  const previousRecordingActive = useRef(false);
  useEffect(() => {
    if (previousRecordingActive.current && !obsState.recording.active) refreshRecordings();
    previousRecordingActive.current = obsState.recording.active;
  }, [obsState.recording.active, refreshRecordings]);

  useEffect(() => window.electronAPI?.recordings.onChanged(refreshRecordings), [refreshRecordings]);
  useEffect(() => {
    const recordings = window.electronAPI?.recordings;
    if (!recordings) return;
    let active = true;
    let receivedEvent = false;
    const unsubscribe = recordings.onWorkState((work) => {
      if (active) {
        receivedEvent = true;
        setRecordingWork(work);
      }
    });
    void recordings
      .getWorkState()
      .then((work) => {
        if (active && !receivedEvent) setRecordingWork(work);
      })
      .catch(() => undefined);
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    const expired = recordingWork.filter(expiredYouTubeConnection);
    const expiredIds = new Set(expired.map((work) => work.id));
    for (const id of shownYouTubeReconnectWork.current) {
      if (!expiredIds.has(id)) shownYouTubeReconnectWork.current.delete(id);
    }
    if (youtubeReconnectWork) return;
    const next = expired.find((work) => !shownYouTubeReconnectWork.current.has(work.id));
    if (next) {
      shownYouTubeReconnectWork.current.add(next.id);
      setYoutubeReconnectError(null);
      setYoutubeReconnectWork(next);
    }
  }, [recordingWork, youtubeReconnectWork]);

  const connectExpiredYouTubeAccount = async () => {
    if (!youtubeReconnectWork || !window.electronAPI?.recordings) return;
    setYoutubeReconnectBusy(true);
    setYoutubeReconnectError(null);
    try {
      await window.electronAPI.recordings.connectYouTube({
        destination: youtubeReconnectWork.destination,
      });
      setYoutubeReconnectWork(null);
    } catch (error) {
      setYoutubeReconnectError(error instanceof Error ? error.message : String(error));
    } finally {
      setYoutubeReconnectBusy(false);
    }
  };

  useEffect(() => {
    const refresh = () => setPendingYouTubeUploads(readPendingYouTubeUploads());
    window.addEventListener(pendingYouTubeUploadsChangedEvent, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(pendingYouTubeUploadsChangedEvent, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const readyYouTubeUploads = pendingYouTubeUploadsFromWork(recordingWork);
  useEffect(() => {
    for (const upload of pendingYouTubeUploadsFromWork(recordingWork)) {
      try {
        if (pendingYouTubeUploadUrl(upload.recordingId) !== upload.url) {
          savePendingYouTubeUpload(upload);
        }
        void window.electronAPI?.recordings
          .acknowledgeYouTubeUpload({
            recordingId: upload.recordingId,
            url: upload.url,
          })
          .catch(() => undefined);
      } catch {
        // Keep the completed work card until browser storage can save the link.
      }
    }
  }, [recordingWork]);
  const reviewableYouTubeUploadsById = new Map(
    pendingYouTubeUploads.map((upload) => [upload.recordingId, upload] as const),
  );
  for (const upload of readyYouTubeUploads) {
    reviewableYouTubeUploadsById.set(upload.recordingId, upload);
  }
  const reviewableYouTubeUploads = [...reviewableYouTubeUploadsById.values()];

  const youtubeUploadJobs = recordingWork.flatMap((work) =>
    work.kind === "youtube-upload" &&
    work.recordingId &&
    (work.phase === "queued" || work.phase === "uploading")
      ? [{ recordingId: work.recordingId, phase: work.phase }]
      : [],
  );

  useEffect(() => {
    const showRecordings = () => {
      if (recordingTabAvailable) changeTab(recordingsTabIndex);
    };
    window.addEventListener(techSelectRecordingEvent, showRecordings);
    return () => {
      window.removeEventListener(techSelectRecordingEvent, showRecordings);
    };
  }, [recordingTabAvailable, recordingsTabIndex, changeTab]);

  useEffect(() => window.electronAPI?.updates.onStatus(setUpdateStatus), []);

  return (
    <Box
      sx={{
        height: "100%",
        minHeight: 0,
        display: "flex",
        minWidth: 0,
      }}
    >
      <PageRail
        items={pageItems}
        value={tab}
        onChange={changeTab}
        actions={(expanded) => (
          <ObsRailControls expanded={expanded} onOpenSettings={() => openSettings("obs")} />
        )}
        bottom={(expanded) => (
          <SidebarFooter
            expanded={expanded}
            settingsActive={tab === settingsTabIndex}
            onConsumerGuide={openConsumerGuide}
            onCreatorGuide={() => startTour("contribute")}
            onOpenSettings={() => openSettings("obs")}
          />
        )}
      />
      <Box
        sx={{
          flex: 1,
          minWidth: 0,
          minHeight: 0,
          display: "flex",
          flexDirection: "column",
          p: { xs: 1, sm: 2 },
        }}
      >
        <UpdateStatusBanner status={updateStatus} onClose={() => setUpdateStatus(null)} />
        {replayDropActive && (
          <Box
            role="status"
            sx={{
              position: "fixed",
              inset: 8,
              zIndex: (theme) => theme.zIndex.modal + 1,
              pointerEvents: "auto",
              display: "grid",
              placeItems: "center",
              border: "3px dashed",
              borderColor: "primary.main",
              borderRadius: 2,
              bgcolor: "rgba(12, 20, 31, 0.9)",
            }}
          >
            <Typography variant="h5">
              {developerTabsAvailable
                ? "Drop replay .dlr files, a ZIP, or a Discord attachment link"
                : "Drop replay .dlr files, a replay folder, or a ZIP"}
            </Typography>
          </Box>
        )}
        {(tab !== settingsTabIndex || replayImportBusy || replayImportMessage) && (
          <Stack
            spacing={1}
            role="status"
            sx={{
              position: "fixed",
              top: 16,
              right: 16,
              width: "min(440px, calc(100vw - 32px))",
              zIndex: (theme) => theme.zIndex.snackbar,
            }}
          >
            {replayImportBusy && <Alert severity="info">Importing replays…</Alert>}
            {replayImportMessage && (
              <Alert
                severity={replayImportMessage.severity}
                onClose={() => setReplayImportMessage(null)}
              >
                {replayImportMessage.text}
              </Alert>
            )}
            {autoArtworkImporting && autoArtworkMessage && (
              <Alert severity="info">{autoArtworkMessage}</Alert>
            )}
            {tab !== settingsTabIndex && autoArtworkError && (
              <Alert severity="warning" onClose={() => setAutoArtworkError(null)}>
                Could not import game artwork: {autoArtworkError}
                <Button size="small" color="inherit" onClick={() => openSettings("artwork")}>
                  Open artwork settings
                </Button>
              </Alert>
            )}
            {tab !== settingsTabIndex &&
              (gameFolderStatus?.issue || replayScanError) &&
              !folderPopupDismissed && (
                <Alert severity="warning" onClose={() => setFolderPopupDismissed(true)}>
                  {gameFolderStatus?.issue ?? `Could not scan replays: ${replayScanError}`}
                  <Button size="small" color="inherit" onClick={() => openSettings("game")}>
                    Open game folder settings
                  </Button>
                </Alert>
              )}
            {tab !== settingsTabIndex &&
              artworkTabAvailable &&
              artworkStatus !== null &&
              artworkStatus.missing.length > 0 &&
              !autoArtworkImporting &&
              !autoArtworkError &&
              !artworkPopupDismissed && (
                <Alert severity="info" onClose={() => setArtworkPopupDismissed(true)}>
                  {artworkStatus.missing.length} artwork image
                  {artworkStatus.missing.length === 1 ? " is" : "s are"} missing. Import artwork to
                  display the missing images.
                  <Button size="small" color="inherit" onClick={() => openSettings("artwork")}>
                    Open artwork settings
                  </Button>
                </Alert>
              )}
          </Stack>
        )}
        <GettingStartedChooser
          menu={tourMenu}
          onChooseConsumer={openConsumerGuide}
          onChoose={startTour}
          onOpenLabbing={
            labbingAvailable
              ? () => {
                  closeTour();
                  changeTab(labbingTabIndex);
                  setLabbingGuideOpen(true);
                }
              : undefined
          }
          onBack={() => setTourView("audience")}
          onClose={closeTour}
        />
        {tourMode && tab !== labbingTabIndex && (
          <AnchoredGuide
            label={gettingStartedGuideOptions[tourMode].title}
            steps={guideSteps[tourMode]}
            stepIndex={tourStepIndex}
            onStepChange={(index) => changeTourStep(tourMode, index)}
            onChooseGuide={() => setTourView("audience")}
            onClose={closeTour}
            launcherAnchor={
              tourMode === "browse" ? "consumer-guide-launcher" : "creator-guide-launcher"
            }
          />
        )}
        {(recordingWork.some((work) => work.phase !== "ready") ||
          reviewableYouTubeUploads.length > 0) && (
          <Stack
            spacing={1}
            aria-live="polite"
            sx={{
              position: "fixed",
              right: 16,
              bottom: 56,
              width: "min(480px, calc(100vw - 32px))",
              maxHeight: "45vh",
              overflowY: "auto",
              zIndex: (theme) => theme.zIndex.modal - 1,
            }}
          >
            {recordingWork
              .filter((work) => work.phase !== "ready")
              .map((work) => (
                <Alert
                  key={work.id}
                  severity={work.phase === "failed" ? "error" : "info"}
                  icon={false}
                  sx={{ py: 0.5 }}
                >
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {work.title}: {work.fileName}
                  </Typography>
                  <Typography variant="caption" component="div">
                    {work.detail}
                  </Typography>
                  {work.phase !== "failed" && (
                    <LinearProgress
                      variant={work.total ? "determinate" : "indeterminate"}
                      value={work.total ? (100 * (work.completed ?? 0)) / work.total : undefined}
                      sx={{ mt: 0.75 }}
                    />
                  )}
                  {work.kind === "youtube-upload" &&
                    (work.phase === "queued" || work.phase === "uploading") &&
                    work.recordingId && (
                      <Button
                        size="small"
                        onClick={() =>
                          void window.electronAPI?.recordings.cancelYouTubeUpload({
                            recordingId: work.recordingId!,
                          })
                        }
                      >
                        Cancel upload
                      </Button>
                    )}
                  {work.kind === "youtube-upload" &&
                    work.phase === "failed" &&
                    work.recordingId && (
                      <>
                        {expiredYouTubeConnection(work) && (
                          <Button
                            size="small"
                            onClick={() => {
                              setYoutubeReconnectError(null);
                              setYoutubeReconnectWork(work);
                            }}
                          >
                            Reconnect account
                          </Button>
                        )}
                        <Button
                          size="small"
                          onClick={() =>
                            void window.electronAPI?.recordings.dismissYouTubeUploadError({
                              recordingId: work.recordingId!,
                            })
                          }
                        >
                          Dismiss
                        </Button>
                      </>
                    )}
                </Alert>
              ))}
            {reviewableYouTubeUploads.map((upload) => (
              <Alert
                key={`youtube-pending:${upload.recordingId}`}
                severity="success"
                icon={false}
                sx={{ py: 0.5 }}
              >
                <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                  <Typography variant="body2" sx={{ fontWeight: 600, flex: 1, minWidth: 0 }}>
                    YouTube upload ready: {upload.fileName}
                  </Typography>
                  <Button
                    size="small"
                    aria-expanded={!collapsedYouTubeCards.has(upload.recordingId)}
                    onClick={() =>
                      setCollapsedYouTubeCards((current) => {
                        const next = new Set(current);
                        if (next.has(upload.recordingId)) next.delete(upload.recordingId);
                        else next.add(upload.recordingId);
                        return next;
                      })
                    }
                  >
                    {collapsedYouTubeCards.has(upload.recordingId) ? "Expand" : "Shrink"}
                  </Button>
                </Stack>
                <Collapse in={!collapsedYouTubeCards.has(upload.recordingId)}>
                  <Typography variant="caption" component="div">
                    Review the uploaded video before replacing the local recording. Scheduled or
                    private videos can be linked while the local file stays available.
                  </Typography>
                  <Stack direction="row" spacing={1} sx={{ mt: 0.5 }}>
                    <Button
                      size="small"
                      onClick={() => {
                        setYoutubeReviewRequest({
                          recordingId: upload.recordingId,
                          url: upload.url,
                          requestId: ++youtubeReviewRequestId.current,
                        });
                        setMountedTabs((current) => ({ ...current, recordings: true }));
                      }}
                    >
                      Review and link
                    </Button>
                    <Button
                      size="small"
                      onClick={() => {
                        try {
                          forgetPendingYouTubeUpload(upload.recordingId);
                        } catch {
                          // The Electron work card can still be dismissed without browser storage.
                        }
                        void window.electronAPI?.recordings
                          .acknowledgeYouTubeUpload({
                            recordingId: upload.recordingId,
                            url: upload.url,
                          })
                          .catch(() => undefined);
                      }}
                    >
                      Forget
                    </Button>
                  </Stack>
                </Collapse>
              </Alert>
            ))}
          </Stack>
        )}
        <Dialog
          open={Boolean(youtubeReconnectWork)}
          onClose={() => {
            if (!youtubeReconnectBusy) setYoutubeReconnectWork(null);
          }}
          maxWidth="sm"
          fullWidth
        >
          <DialogTitle>Reconnect YouTube account</DialogTitle>
          <DialogContent>
            <Stack spacing={1.5} sx={{ pt: 1 }}>
              <Typography variant="body2">
                The {youtubeReconnectWork?.destination === "combos" ? "Labatar (combos)" : "sets"}{" "}
                YouTube connection expired or was revoked. Connect that account again to retry the
                upload.
              </Typography>
              {youtubeReconnectWork?.fileName && (
                <Typography variant="body2" color="text.secondary">
                  Failed upload: {youtubeReconnectWork.fileName}
                </Typography>
              )}
              {youtubeReconnectError && <Alert severity="error">{youtubeReconnectError}</Alert>}
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button disabled={youtubeReconnectBusy} onClick={() => setYoutubeReconnectWork(null)}>
              Close
            </Button>
            <Button
              variant="contained"
              disabled={youtubeReconnectBusy}
              onClick={() => void connectExpiredYouTubeAccount()}
            >
              {youtubeReconnectBusy ? "Connecting…" : "Connect account"}
            </Button>
          </DialogActions>
        </Dialog>
        <Box
          sx={{
            display: tab === settingsTabIndex ? "flex" : "none",
            flex: "1 1 auto",
            minHeight: 0,
            minWidth: 0,
            flexDirection: "column",
            overflow: "hidden",
          }}
        >
          <Typography variant="h5" component="h1" sx={{ fontWeight: 600, mb: 1.5 }}>
            Settings
          </Typography>
          <Tabs
            value={settingsSection}
            onChange={(_, section: "game" | "artwork" | "obs") => setSettingsSection(section)}
            aria-label="Settings sections"
            variant="scrollable"
            sx={{ borderBottom: 1, borderColor: "divider", flexShrink: 0 }}
          >
            <Tab value="game" label="Game folder" id="settings-tab-game" />
            {artworkTabAvailable && (
              <Tab value="artwork" label="Artwork" id="settings-tab-artwork" />
            )}
            <Tab value="obs" label="OBS" id="settings-tab-obs" />
          </Tabs>
          <Box sx={{ flex: 1, minHeight: 0, overflowY: "auto", pt: 2 }}>
            {settingsSection === "game" && (
              <Stack spacing={1.5} role="tabpanel" aria-labelledby="settings-tab-game">
                <Typography
                  variant="body2"
                  color={gameFolderStatus?.issue ? "warning.main" : "text.secondary"}
                  title={gameFolderStatus?.folder ?? undefined}
                >
                  {gameFolderStatus === null
                    ? "Checking game folder…"
                    : (gameFolderStatus.folder ?? "No game folder selected")}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Select the game&apos;s installation folder. Labatar finds replay files and
                  data_packages artwork inside it.
                </Typography>
                {gameFolderStatus?.issue && (
                  <Alert severity="warning">{gameFolderStatus.issue}</Alert>
                )}
                <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
                  <Button variant="contained" onClick={() => void chooseGameFolder()}>
                    Choose game folder
                  </Button>
                  <Button
                    variant="outlined"
                    disabled={!gameFolderStatus?.folder}
                    onClick={() => setGameFolderRefreshToken((current) => current + 1)}
                  >
                    Rescan replays
                  </Button>
                </Stack>
              </Stack>
            )}
            {artworkTabAvailable && settingsSection === "artwork" && (
              <Stack spacing={1.5} role="tabpanel" aria-labelledby="settings-tab-artwork">
                <Typography
                  variant="body2"
                  color={
                    artworkStatusError || artworkStatus?.missing.length
                      ? "warning.main"
                      : "text.secondary"
                  }
                >
                  {artworkStatusError
                    ? "Status unavailable"
                    : artworkStatus === null
                      ? "Checking artwork…"
                      : artworkStatus.missing.length === 0
                        ? "All known artwork available"
                        : `${artworkStatus.missing.length} artwork image${artworkStatus.missing.length === 1 ? "" : "s"} missing`}
                </Typography>
                <ArtworkPanel onImported={artworkImported} autoImporting={autoArtworkImporting} />
              </Stack>
            )}
            {settingsSection === "obs" && (
              <Box role="tabpanel" aria-labelledby="settings-tab-obs">
                <ObsRecordingPanel />
              </Box>
            )}
          </Box>
        </Box>
        <Box
          sx={{
            display: tab === 0 ? "flex" : "none",
            flex: "1 1 auto",
            minHeight: 0,
            minWidth: 0,
            flexDirection: "column",
            overflowY: "auto",
          }}
        >
          <ReplayAnalysis
            active={tab === 0}
            showGrid={mountedTabs.replay}
            onReplayUserChange={setReplayUser}
            onImportReplays={
              window.electronAPI?.replays ? () => void chooseReplayImport() : undefined
            }
            replayImportBusy={replayImportBusy}
            recordingsRefreshToken={recordingsRefreshToken}
            gameFolder={gameFolderStatus?.folder ?? null}
            gameFolderRefreshToken={gameFolderRefreshToken}
            onScanError={setReplayScanError}
            onReplaysChanged={refreshReplaysAndRecordings}
          />
        </Box>
        {recordingTabAvailable && mountedTabs.recordings && (
          <Box
            sx={{
              display: tab === recordingsTabIndex ? "block" : "none",
              flex: "1 1 auto",
              minHeight: 0,
              minWidth: 0,
              overflow: "hidden",
            }}
          >
            <RecordingViewer
              active={tab === recordingsTabIndex}
              refreshToken={recordingsRefreshToken}
              mode="recordings"
              replayUser={replayUser}
              youtubeReviewRequest={youtubeReviewRequest}
              youtubeUploadJobs={youtubeUploadJobs}
            />
          </Box>
        )}
        {developerTabsAvailable && mountedTabs.capture && (
          <Box
            sx={{
              display: tab === captureTabIndex ? "block" : "none",
              flex: "1 1 auto",
              minHeight: 0,
              overflowY: "auto",
            }}
          >
            <MoveCapturePanel
              active={tab === captureTabIndex}
              blackoutStatus={blackoutStatus}
              refreshBlackoutStatus={refreshBlackoutStatus}
            />
          </Box>
        )}
        {developerTabsAvailable && mountedTabs.nerdProcessing && (
          <Box
            sx={{
              display: tab === nerdProcessingTabIndex ? "block" : "none",
              flex: "1 1 auto",
              minHeight: 0,
              minWidth: 0,
              overflow: "hidden",
            }}
          >
            <RecordingViewer
              active={tab === nerdProcessingTabIndex}
              refreshToken={recordingsRefreshToken}
              mode="nerd-processing"
              youtubeUploadJobs={youtubeUploadJobs}
            />
          </Box>
        )}
        {mountedTabs.combos && (
          <Box
            sx={{
              display: tab === combosTabIndex ? "block" : "none",
              flex: "1 1 auto",
              minHeight: 0,
              overflowY: "auto",
            }}
          >
            <CharactersPage
              active={tab === combosTabIndex}
              artworkRevision={artworkRevision}
              guideComboStep={
                tourMode && guideSteps[tourMode][tourStepIndex]?.destination === "combos"
                  ? tourStepIndex
                  : null
              }
            />
          </Box>
        )}
        {developerTabsAvailable && mountedTabs.tech && (
          <Box
            sx={{
              display: tab === techTabIndex ? "block" : "none",
              flex: "1 1 auto",
              minHeight: 0,
              overflowY: "auto",
            }}
          >
            <TechSection />
          </Box>
        )}
        {labbingApi && tab === labbingTabIndex && (
          <Box sx={{ flex: "1 1 auto", minHeight: 0, overflowY: "auto" }}>
            <LabbingPage
              api={labbingApi}
              guideOpen={labbingGuideOpen}
              onGuideOpenChange={setLabbingGuideOpen}
            />
          </Box>
        )}
      </Box>
    </Box>
  );
}

function SidebarAction({
  expanded,
  label,
  icon,
  onClick,
  anchor,
  disabled,
  tooltip,
  active,
}: {
  expanded: boolean;
  label: string;
  icon: ReactNode;
  onClick: () => void;
  anchor?: string;
  disabled?: boolean;
  tooltip?: string;
  active?: boolean;
}) {
  return (
    <Tooltip title={tooltip ?? label} placement="right">
      <span style={{ display: "block" }}>
        <Button
          fullWidth
          size="small"
          aria-label={label}
          aria-current={active ? "page" : undefined}
          data-guide-anchor={anchor}
          disabled={disabled}
          onClick={onClick}
          sx={{
            minWidth: 0,
            minHeight: 42,
            px: expanded ? 1.25 : 0,
            justifyContent: expanded ? "flex-start" : "center",
            gap: expanded ? 1.5 : 0,
            color: active ? "primary.main" : "text.secondary",
            bgcolor: active ? "action.selected" : "transparent",
            textTransform: "none",
            whiteSpace: "nowrap",
            overflow: "hidden",
            "&:hover": { bgcolor: "action.hover", color: "text.primary" },
          }}
        >
          <Box sx={{ width: 24, height: 24, flex: "0 0 24px" }}>{icon}</Box>
          {expanded && (
            <Typography variant="body2" noWrap>
              {label}
            </Typography>
          )}
        </Button>
      </span>
    </Tooltip>
  );
}

function SidebarFooter({
  expanded,
  settingsActive,
  onConsumerGuide,
  onCreatorGuide,
  onOpenSettings,
}: {
  expanded: boolean;
  settingsActive: boolean;
  onConsumerGuide: () => void;
  onCreatorGuide: () => void;
  onOpenSettings: () => void;
}) {
  const [appVersion, setAppVersion] = useState<string | null>(null);
  const [catalogBackend, setCatalogBackend] = useState<"local" | "hosted" | null>(null);
  const [catalogSwitching, setCatalogSwitching] = useState(false);
  const [catalogSwitchError, setCatalogSwitchError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void window.electronAPI?.app
      .getVersion()
      .then((version) => {
        if (active) setAppVersion(version);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const backendApi = window.electronAPI?.catalogBackend;
    if (!developerTabsAvailable || !backendApi) return;
    void backendApi.get().then(
      (backend) => setCatalogBackend(backend.mode),
      (error) => setCatalogSwitchError(String(error)),
    );
  }, []);

  async function switchCatalogBackend() {
    if (!catalogBackend || !window.electronAPI?.catalogBackend) return;
    setCatalogSwitching(true);
    setCatalogSwitchError(null);
    try {
      await window.electronAPI.catalogBackend.set(catalogBackend === "local" ? "hosted" : "local");
      window.location.reload();
    } catch (error) {
      setCatalogSwitchError(error instanceof Error ? error.message : String(error));
      setCatalogSwitching(false);
    }
  }

  return (
    <Box
      component="footer"
      sx={{
        px: 0.5,
        pb: 1,
        display: "grid",
        gap: 0.25,
      }}
    >
      <SidebarAction
        expanded={expanded}
        label="Consumer guide"
        icon={<HelpOutlinedIcon />}
        onClick={onConsumerGuide}
        anchor="consumer-guide-launcher"
      />
      <SidebarAction
        expanded={expanded}
        label="Creator guide"
        icon={<CreateOutlinedIcon />}
        onClick={onCreatorGuide}
        anchor="creator-guide-launcher"
      />
      <SidebarAction
        expanded={expanded}
        label="Settings"
        icon={<SettingsIcon />}
        active={settingsActive}
        onClick={onOpenSettings}
        anchor="settings-button"
      />
      {developerTabsAvailable && catalogBackend && (
        <>
          <SidebarAction
            expanded={expanded}
            label={`Catalog: ${catalogBackend === "local" ? "Local Wrangler" : "Hosted"}`}
            icon={<StorageIcon />}
            disabled={catalogSwitching}
            tooltip={catalogSwitchError ?? "Switch catalog backend and reload the app"}
            onClick={() => void switchCatalogBackend()}
          />
          {expanded && catalogSwitchError && (
            <Typography variant="caption" color="error">
              {catalogSwitchError}
            </Typography>
          )}
        </>
      )}
      <SidebarAction
        expanded={expanded}
        label="Join Discord server"
        icon={<Box component="img" src={discordSymbol} alt="" sx={{ width: 24, height: 20 }} />}
        onClick={() => void window.electronAPI?.app.openDiscord()}
      />
      <Typography
        variant="caption"
        color="text.secondary"
        noWrap
        sx={{ textAlign: "center", fontSize: expanded ? undefined : "0.65rem", mt: 0.5 }}
      >
        {appVersion ? `v${appVersion}` : ""}
      </Typography>
    </Box>
  );
}

if (!root) {
  throw new Error("Root element not found");
}

const developerTabsAvailable = import.meta.env.DEV;
createRoot(root).render(
  <StrictMode>
    <ThemeProvider theme={darkTheme}>
      <Box
        sx={{
          height: "100vh",
          minHeight: 0,
          width: "100%",
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          backgroundColor: "background.default",
        }}
      >
        <Box sx={{ flex: "1 1 auto", minHeight: 0, overflow: "hidden" }}>
          <AgGridProvider modules={agGridModules}>
            <ObsRecordingProvider>
              <App />
            </ObsRecordingProvider>
          </AgGridProvider>
        </Box>
      </Box>
    </ThemeProvider>
  </StrictMode>,
);
