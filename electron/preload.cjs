const { contextBridge, ipcRenderer, webUtils } = require("electron");

function sendRendererProfileSnapshot() {
  try {
    const heap = process.getHeapStatistics();
    const blink = process.getBlinkMemoryInfo();
    const videos = Array.from(document.querySelectorAll("video"));
    const activeTab = document.querySelector('[role="tab"][aria-selected="true"]');
    ipcRenderer.send("diagnostics:renderer-profile", {
      activeTab: activeTab?.textContent?.trim() ?? null,
      heapUsedKiB: heap.usedHeapSize,
      heapLimitKiB: heap.heapSizeLimit,
      blinkAllocatedKiB: blink.allocated,
      blinkTotalKiB: blink.total,
      videoCount: videos.length,
      videos: videos.slice(0, 4).map((video) => ({
        visible: video.getClientRects().length > 0,
        playing: !video.paused && !video.ended,
        sourceLoaded: Boolean(video.currentSrc),
        readyState: video.readyState,
        width: video.videoWidth,
        height: video.videoHeight,
      })),
    });
  } catch {
    // Profiling must never interrupt the renderer or recording controls.
  }
}

function startRendererProfileSnapshots() {
  sendRendererProfileSnapshot();
  window.setInterval(sendRendererProfileSnapshot, 10_000);
}

if (document.readyState === "loading") {
  window.addEventListener("DOMContentLoaded", startRendererProfileSnapshots, { once: true });
} else {
  startRendererProfileSnapshots();
}

contextBridge.exposeInMainWorld("electronAPI", {
  platform: process.platform,
  app: {
    getVersion: () => ipcRenderer.invoke("app:get-version"),
    openDiscord: () => ipcRenderer.invoke("app:open-discord"),
    openPlayerLink: (url) => ipcRenderer.invoke("app:open-player-link", url),
  },
  labbing: {
    getState: () => ipcRenderer.invoke("labbing:get-state"),
    setRecovery: (request) => ipcRenderer.invoke("labbing:set-recovery", request),
    onState: (listener) => {
      const handler = (_, state) => listener(state);
      ipcRenderer.on("labbing:state", handler);
      return () => ipcRenderer.removeListener("labbing:state", handler);
    },
  },
  capture: {
    getState: () => ipcRenderer.invoke("capture:get-state"),
    setSettings: (request) => ipcRenderer.invoke("capture:set-settings", request),
    setChapterSettings: (request) => ipcRenderer.invoke("capture:set-chapter-settings", request),
    toggle: () => ipcRenderer.invoke("capture:toggle"),
    addChapter: () => ipcRenderer.invoke("capture:add-chapter"),
    setAutoGameChapters: (enabled) =>
      ipcRenderer.invoke("capture:set-auto-game-chapters", { enabled }),
    setAutoClipManualChapters: (enabled) =>
      ipcRenderer.invoke("capture:set-auto-clip-manual-chapters", { enabled }),
    onState: (listener) => {
      const handler = (_, state) => listener(state);
      ipcRenderer.on("capture:state", handler);
      return () => ipcRenderer.removeListener("capture:state", handler);
    },
  },
  obs: {
    getState: () => ipcRenderer.invoke("obs:get-state"),
    getAppState: () => ipcRenderer.invoke("obs:get-app-state"),
    getSettings: () => ipcRenderer.invoke("obs:get-settings"),
    selectRecordDirectory: () => ipcRenderer.invoke("obs:select-record-directory"),
    connect: (request) => ipcRenderer.invoke("obs:connect", request),
    openApp: () => ipcRenderer.invoke("obs:open-app"),
    clearPassword: () => ipcRenderer.invoke("obs:clear-password"),
    disconnect: () => ipcRenderer.invoke("obs:disconnect"),
    prepareProfile: (request) => ipcRenderer.invoke("obs:prepare-profile", request),
    setupScenes: (request) => ipcRenderer.invoke("obs:setup-scenes", request),
    setScene: (sceneName) => ipcRenderer.invoke("obs:set-scene", sceneName),
    setSourceToggle: (key, enabled) =>
      ipcRenderer.invoke("obs:set-source-toggle", { key, enabled }),
    startRecording: (request) => ipcRenderer.invoke("obs:start-recording", request),
    startManualRecording: (request) => ipcRenderer.invoke("obs:start-manual-recording", request),
    startComboRecording: (request) => ipcRenderer.invoke("obs:start-combo-recording", request),
    getComboInputBindings: () => ipcRenderer.invoke("obs:get-combo-input-bindings"),
    detectControllerButton: () => ipcRenderer.invoke("obs:detect-controller-button"),
    cancelControllerButtonDetection: () =>
      ipcRenderer.invoke("obs:cancel-controller-button-detection"),
    getControllerBindingArtwork: () => ipcRenderer.invoke("obs:get-controller-binding-artwork"),
    setComboInputBindings: (bindings) =>
      ipcRenderer.invoke("obs:set-combo-input-bindings", { bindings }),
    stopRecording: () => ipcRenderer.invoke("obs:stop-recording"),
    setAutomaticRecording: (enabled) => ipcRenderer.invoke("obs:set-automatic-recording", enabled),
    onState: (listener) => {
      const handler = (_, state) => listener(state);
      ipcRenderer.on("obs:state", handler);
      return () => ipcRenderer.removeListener("obs:state", handler);
    },
  },
  replays: {
    getFolder: () => ipcRenderer.invoke("replays:get-folder"),
    importDropped: (files) => {
      const paths = files.map((file) => webUtils.getPathForFile(file));
      if (paths.some((filePath) => !filePath)) {
        throw new Error("Could not read a dropped file from disk. Use Import replays instead.");
      }
      return ipcRenderer.invoke("replays:import-dropped", paths);
    },
    chooseImport: () => ipcRenderer.invoke("replays:choose-import"),
    importLink: (url) => ipcRenderer.invoke("replays:import-link", url),
    getGameFolderStatus: () => ipcRenderer.invoke("replays:get-game-folder-status"),
    selectFolder: () => ipcRenderer.invoke("replays:select-folder"),
    getCachedScan: (folder) => ipcRenderer.invoke("replays:get-cached-scan", folder),
    scanFolder: (folder, request) => ipcRenderer.invoke("replays:scan-folder", folder, request),
    resolvePortraits: (request) => ipcRenderer.invoke("replays:resolve-portraits", request),
    showInFolder: (request) => ipcRenderer.invoke("replays:show-in-folder", request),
    zip: (request) => ipcRenderer.invoke("replays:zip", request),
    stagingStatus: () => ipcRenderer.invoke("replays:staging-status"),
    stagingPreview: (request) => ipcRenderer.invoke("replays:staging-preview", request),
    stage: (request) => ipcRenderer.invoke("replays:stage", request),
    restoreStaged: () => ipcRenderer.invoke("replays:restore-staged"),
    onScanProgress: (listener) => {
      const handler = (_, progress) => listener(progress);
      ipcRenderer.on("replays:scan-progress", handler);
      return () => ipcRenderer.removeListener("replays:scan-progress", handler);
    },
  },
  recordings: {
    getWorkState: () => ipcRenderer.invoke("recordings:get-work-state"),
    onWorkState: (listener) => {
      const handler = (_, work) => listener(work);
      ipcRenderer.on("recordings:work-state", handler);
      return () => ipcRenderer.removeListener("recordings:work-state", handler);
    },
    onChanged: (listener) => {
      const handler = () => listener();
      ipcRenderer.on("recordings:changed", handler);
      return () => ipcRenderer.removeListener("recordings:changed", handler);
    },
    onFinalized: (listener) => {
      const handler = (_, result) => listener(result);
      ipcRenderer.on("recordings:finalized", handler);
      return () => ipcRenderer.removeListener("recordings:finalized", handler);
    },
    list: (request) => ipcRenderer.invoke("recordings:list", request),
    combineSets: (request) => ipcRenderer.invoke("recordings:combine-sets", request),
    splitSets: (request) => ipcRenderer.invoke("recordings:split-sets", request),
    getOriginalComboInputs: (request) =>
      ipcRenderer.invoke("recordings:get-original-combo-inputs", request),
    reprocessComboInputs: (request) =>
      ipcRenderer.invoke("recordings:reprocess-combo-inputs", request),
    setComboInputBindings: (request) =>
      ipcRenderer.invoke("recordings:set-combo-input-bindings", request),
    getComboInputBindings: (request) =>
      ipcRenderer.invoke("recordings:get-combo-input-bindings", request),
    setComboInputEdit: (request) => ipcRenderer.invoke("recordings:set-combo-input-edit", request),
    importComboMp4: () => ipcRenderer.invoke("recordings:import-combo-mp4"),
    importMp4: () => ipcRenderer.invoke("recordings:import-mp4"),
    getChapters: (request) => ipcRenderer.invoke("recordings:get-chapters", request),
    openFrameReader: (request) => ipcRenderer.invoke("recordings:frame-reader-open", request),
    readFrame: (request) => ipcRenderer.invoke("recordings:frame-reader-read", request),
    closeFrameReader: (request) => ipcRenderer.invoke("recordings:frame-reader-close", request),
    exportClip: (request) => ipcRenderer.invoke("recordings:export-clip", request),
    exportClipFast: (request) => ipcRenderer.invoke("recordings:export-clip-fast", request),
    exportCaption: (request) => ipcRenderer.invoke("recordings:export-caption", request),
    renderComboInputs: (request) => ipcRenderer.invoke("recordings:render-combo-inputs", request),
    trimClip: (request) => ipcRenderer.invoke("recordings:trim-clip", request),
    createF10Clips: (request) => ipcRenderer.invoke("recordings:create-f10-clips", request),
    renameRecording: (request) => ipcRenderer.invoke("recordings:rename", request),
    reprocessName: (request) => ipcRenderer.invoke("recordings:reprocess-name", request),
    addGameChapters: (request) => ipcRenderer.invoke("recordings:add-game-chapters", request),
    openYouTubeStudio: (request) => ipcRenderer.invoke("recordings:open-youtube-studio", request),
    getYouTubeUploadStatus: (request) =>
      ipcRenderer.invoke("recordings:youtube-upload-status", request),
    connectYouTube: (request) => ipcRenderer.invoke("recordings:youtube-connect", request),
    disconnectYouTube: (request) => ipcRenderer.invoke("recordings:youtube-disconnect", request),
    uploadToYouTube: (request) => ipcRenderer.invoke("recordings:youtube-upload", request),
    cancelYouTubeUpload: (request) =>
      ipcRenderer.invoke("recordings:youtube-upload-cancel", request),
    dismissYouTubeUploadError: (request) =>
      ipcRenderer.invoke("recordings:youtube-upload-dismiss-error", request),
    acknowledgeYouTubeUpload: (request) =>
      ipcRenderer.invoke("recordings:youtube-upload-acknowledge", request),
    openYouTubeTerms: () => ipcRenderer.invoke("recordings:open-youtube-terms"),
    openYouTubeUrl: (request) => ipcRenderer.invoke("recordings:open-youtube-url", request),
    getYouTubeReplacementInfo: (request) =>
      ipcRenderer.invoke("recordings:youtube-replacement-info", request),
    setYouTubeLink: (request) => ipcRenderer.invoke("recordings:set-youtube-link", request),
    openYouTubeVideo: (request) => ipcRenderer.invoke("recordings:open-youtube-video", request),
    setTags: (request) => ipcRenderer.invoke("recordings:set-tags", request),
    saveAnalysis: (request) => ipcRenderer.invoke("recordings:save-analysis", request),
    saveFramebarSequence: (request) =>
      ipcRenderer.invoke("recordings:save-framebar-sequence", request),
    reviewFramebarSequence: (request) =>
      ipcRenderer.invoke("recordings:review-framebar-sequence", request),
    setMoveEvidence: (request) => ipcRenderer.invoke("recordings:set-move-evidence", request),
    reviewCapture: (request) => ipcRenderer.invoke("recordings:review-capture", request),
    deleteRecording: (request) => ipcRenderer.invoke("recordings:delete", request),
    replaceClipParents: (pairs) => ipcRenderer.invoke("recordings:replace-clip-parents", pairs),
    deletePendingMove: (request) => ipcRenderer.invoke("recordings:delete-pending-move", request),
    deleteMoveTake: (request) => ipcRenderer.invoke("recordings:delete-move-take", request),
    startDrag: (request) => ipcRenderer.send("recordings:start-drag", request),
    onDragFinished: (listener) => {
      const handler = () => listener();
      ipcRenderer.on("recordings:drag-finished", handler);
      return () => ipcRenderer.removeListener("recordings:drag-finished", handler);
    },
  },
  catalogPublisher: {
    selectGuideVideo: () => ipcRenderer.invoke("catalog:select-guide-video"),
    getGuidePublication: (id, interactive = false) =>
      ipcRenderer.invoke("catalog:guide-publication", id, interactive),
    publishCombo: (request) => ipcRenderer.invoke("catalog:publish-combo", request),
    publishTech: (request) => ipcRenderer.invoke("catalog:publish-tech", request),
    unpublishPlayer: (request) => ipcRenderer.invoke("catalog:unpublish-player", request),
    unpublishCombo: (request) => ipcRenderer.invoke("catalog:unpublish-combo", request),
    isOwner: () => ipcRenderer.invoke("catalog:is-owner"),
  },
  videoLibrary: {
    list: () => ipcRenderer.invoke("video-library:list"),
    chooseMp4: () => ipcRenderer.invoke("video-library:choose-mp4"),
    fromRecording: (id) => ipcRenderer.invoke("video-library:from-recording", id),
  },
  guideVideo: {
    startRecording: (title) => ipcRenderer.invoke("guide-video:start-recording", title),
    stopRecording: (sessionId) => ipcRenderer.invoke("guide-video:stop-recording", sessionId),
    export: (request) => ipcRenderer.invoke("guide-video:export", request),
  },
  catalogBackend: {
    get: () => ipcRenderer.invoke("catalog-backend:get"),
    set: (mode) => ipcRenderer.invoke("catalog-backend:set", mode),
  },
  comboCandidates: {
    uploadAccess: () => ipcRenderer.invoke("combo-candidates:upload-access"),
    requestUploadAccess: () => ipcRenderer.invoke("combo-candidates:request-upload-access"),
    submit: (request) => ipcRenderer.invoke("combo-candidates:submit", request),
    onUploadProgress: (listener) => {
      const handler = (_, progress) => listener(progress);
      ipcRenderer.on("combo-candidates:upload-progress", handler);
      return () => ipcRenderer.removeListener("combo-candidates:upload-progress", handler);
    },
    list: (request) => ipcRenderer.invoke("combo-candidates:list", request),
    approve: (request) => ipcRenderer.invoke("combo-candidates:approve", request),
    edit: (request) => ipcRenderer.invoke("combo-candidates:edit", request),
    reject: (request) => ipcRenderer.invoke("combo-candidates:reject", request),
    markUploaded: (request) => ipcRenderer.invoke("combo-candidates:uploaded", request),
    removeUploaded: (request) => ipcRenderer.invoke("combo-candidates:remove-uploaded", request),
    download: (request) => ipcRenderer.invoke("combo-candidates:download", request),
  },
  artwork: {
    getStatus: () => ipcRenderer.invoke("artwork:get-status"),
    extract: (request) => ipcRenderer.invoke("artwork:extract", request),
    browseMatches: (request) => ipcRenderer.invoke("artwork:browse-matches", request),
    cancel: (request) => ipcRenderer.invoke("artwork:cancel", request),
    onProgress: (listener) => {
      const handler = (_, progress) => listener(progress);
      ipcRenderer.on("artwork:progress", handler);
      return () => ipcRenderer.removeListener("artwork:progress", handler);
    },
  },
  moveCatalog: {
    load: () => ipcRenderer.invoke("move-catalog:load"),
    knownVariants: () => ipcRenderer.invoke("move-catalog:known-variants"),
    save: (request) => ipcRenderer.invoke("move-catalog:save", request),
  },
  moveCapture: {
    getState: () => ipcRenderer.invoke("move-capture:get-state"),
    arm: (request) => ipcRenderer.invoke("move-capture:arm", request),
    disarm: () => ipcRenderer.invoke("move-capture:disarm"),
    automaticStart: (request) => ipcRenderer.invoke("move-capture:automatic-start", request),
    automaticStatus: () => ipcRenderer.invoke("move-capture:automatic-status"),
    automaticPause: () => ipcRenderer.invoke("move-capture:automatic-pause"),
    automaticResume: () => ipcRenderer.invoke("move-capture:automatic-resume"),
    automaticCancel: () => ipcRenderer.invoke("move-capture:automatic-cancel"),
    onAutomaticState: (listener) => {
      const handler = (_, state) => listener(state);
      ipcRenderer.on("move-capture:automatic-state", handler);
      return () => ipcRenderer.removeListener("move-capture:automatic-state", handler);
    },
    onState: (listener) => {
      const handler = (_, state) => listener(state);
      ipcRenderer.on("move-capture:state", handler);
      return () => ipcRenderer.removeListener("move-capture:state", handler);
    },
  },
  devBlackout: {
    status: () => ipcRenderer.invoke("dev-blackout:status"),
    start: (request) => ipcRenderer.invoke("dev-blackout:start", request),
    restore: () => ipcRenderer.invoke("dev-blackout:restore"),
  },
  processingConfiguration: {
    load: () => ipcRenderer.invoke("processing-config:load"),
    save: (request) => ipcRenderer.invoke("processing-config:save", request),
    export: () => ipcRenderer.invoke("processing-config:export"),
    import: (request) => ipcRenderer.invoke("processing-config:import", request),
  },
  updates: {
    onStatus: (listener) => {
      const handler = (_, status) => listener(status);
      ipcRenderer.on("updates:status", handler);
      return () => ipcRenderer.removeListener("updates:status", handler);
    },
  },
});
