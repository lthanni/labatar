# Labatar

Labatar is an unofficial Windows companion app for reviewing Avatar Legends: The Fighting Game replays, recording matches with OBS, and making clips. It reads local game files and controls OBS through its WebSocket server; it does not modify the game or inject into gameplay.

## Download

Download the latest Windows installer from the [GitHub Releases page](https://github.com/lthanni/labatar/releases/latest).

Run the `.exe` installer and launch Labatar from the Start menu. Windows may show a SmartScreen warning because the installer is not currently code-signed; verify that the installer came from the Labatar GitHub Releases page before continuing.

## Match history

### Browser version

The browser version runs Match History and a read-only Combos catalog without installing the Windows app. Choose the Avatar Legends game folder to scan `.dlr` replays recursively, read available rating logs, and load portraits from local `.pak` files. Files stay in your browser session and are not uploaded. If your browser blocks the installation folder, choose `replays` first, then optionally add `logs` and `data_packages` in the page. Choose a folder again to include newly created files. The optional **Folder picker with rescan** supports direct rescans where the browser permits persistent folder access; Chromium blocks that picker under Windows Program Files. The **Combos** tab works without choosing a game folder; its Browse by starter view shows published combos by character, support, and starter, and Raw provides the full table. Choose **Load portraits** there to show character and support portraits in the selectors; until artwork is loaded, the selectors show initials. It loads published YouTube videos from the public catalog. Editing, personal tracking, recording, and publishing remain in the Windows app.

Choose a character and support, then copy the address to share the pairing. For example, `/labatar/characters/aang/gyatso/` opens Aang with Gyatso, and `?tab=tech` opens the Tech tab for that pairing. Browser Back and Forward restore the pairing and section from the URL.

To run it locally:

```powershell
vp run web:dev
```

To build the static site for GitHub Pages, run `vp run web:build`. The output is in `web-dist/`. The Pages workflow publishes it at `https://lthanni.github.io/labatar/` after GitHub Pages is configured to use **GitHub Actions** and the changes are pushed to `master`.

### Windows app

1. Launch Labatar.
2. Open the cog-shaped **Settings** dialog and choose your game folder under **Game folder**. Labatar starts with the usual Steam installation folder when it exists:
   `C:\Program Files (x86)\Steam\steamapps\common\Avatar Legends The Fighting Game`
3. Select the player.
4. Use the matchup portraits, opponent filter, and date range to filter the analysis and replay table.

The app scans `.dlr` files recursively, ignores duplicate file contents, and supports right-click actions for opening a replay or set in File Explorer and exporting replays as a ZIP.

Match history also shows set results, ranked MMR changes, activity and win-rate trends, and matchup breakdowns. When a set has a linked recording, you can open it directly from the set row.

## Record with OBS

OBS Studio must be running with its WebSocket server enabled (**Tools > WebSocket Server Settings**). The default port is `4455`. In Labatar, open the cog-shaped **Settings** dialog and expand **OBS** to enter the matching port and password, then connect. If OBS is not running, **attempt to open OBS** can try to launch it. **Apply Labatar OBS setup** prepares the Labatar recording profile and one game scene; review your OBS setup before using it because it manages the Labatar scene collection. With the game open, use the scene source switches to show the P2 bar below P1 or change the audio and microphone inputs.

- **Start automatic recording** monitors game logs and starts and stops OBS recordings for matches it can identify. Labatar can keep one recording across games in a recognized lobby, link matching replays, and name a set using your history against that opponent. Matches without enough reliable identity information may not be recorded automatically.
- If a lobby closes before any game starts, Labatar keeps the short recording as **No game started** instead of assigning guessed players or a set number. The logs do not always distinguish a declined match from another early exit.
- **Start recording** begins a manual recording immediately; stop it in Labatar when finished. The configurable global capture shortcut defaults to **F9**.
- In the **Combos** tab, **+ Record local combo** creates a personal combo draft for the selected character and support, then begins a lab recording with a connected Xbox-compatible controller. Labatar saves timestamped directions and button states alongside the MP4. In Recordings, select the successful range and use **Trim & replace** or export a clip; the combo follows the retained clip and its suggested route updates from that clip's inputs. The route assumes the player faces right and can be edited after recording.
- On the **Combos** page, select a combo and choose **Record for this combo**. Stop from the combo detail panel, with F9, or in OBS; Labatar links the finished recording to that combo. If a recording was already linked, the new recording becomes the combo's link after it finishes.
- Press **F10** during an active recording to add an unnamed chapter directly to the Hybrid MP4. With **Auto-clip 30 seconds before manual chapters** enabled (the default), Labatar makes a clip of up to 30 seconds before each marker after the recording finishes. You can turn auto-clipping off without disabling F10 chapters. The Recordings tab also offers **Create 30-second clips from manual chapters** for older recordings or retries.

Automatic game-start chapters are a separate, optional setting in OBS settings. Labatar adds them after replay linking, preserving F10 chapters. This can require temporary free space roughly equal to the MP4 size, and games without trustworthy timing are skipped.

## Review recordings and clips

The **Recordings** tab plays local recordings and clips. Chapter ticks on the timeline show their titles on hover and seek to the chapter when clicked. You can filter recordings and clips, add tags, rename recordings, export a selected video range as a clip, and use the recording's menu to rebuild an automatic name or add game-start chapters. For a recording without chapters or an exported clip, the same range selector offers **Trim & replace**: it re-encodes the selected range and permanently replaces the video and its metadata in place. Recordings with linked match, move, or analysis data, child clips, or a YouTube link cannot be trimmed this way. Linked clips appear under their source recording, with chevrons to expand or hide nested clips. Collapsing a branch does not change the selected video; a recording's details also link back to its source or child clips.

The v0.5.2 installer does not bundle Google OAuth credentials, so in-app YouTube uploads are unavailable in this release. In a configured build, select a recording and choose **Upload to YouTube**. On first use, sign in to the Labatar catalog with an email granted YouTube upload access, then connect your YouTube account in the system browser. Labatar keeps separate **Sets account** and **Labatar account (combos)** connections using the same bundled OAuth client ID. The existing connected account remains the sets account. Recordings tagged as combos default to the Labatar account; clearly identified match recordings default to the sets account. Other recordings also use the sets destination by default but remain unlisted. Check or change **YouTube destination** in the upload dialog before uploading, and connect each destination to the intended channel. Match recordings headed to the sets account default to **Public** and fill the description and YouTube tags with both players' available character and support names plus `#Avatar`. The hashtags can be edited. Sets can also be scheduled for public release using your local date and time; YouTube keeps a scheduled upload private until that time. Other uploads default to **Unlisted**. Made for Kids defaults to **No**. The dialog closes and an activity card shows transfer progress, with an option to cancel. You can queue uploads for other recordings while one is in progress; Labatar uploads them one at a time. Labatar can resume interrupted chunks during the current session. When YouTube returns a video link, the card remains available for **Review and link**, including after restarting Labatar. The recording's **Upload to YouTube** action also becomes **Review and link**. Reviewing from the card opens the dialog over your current tab. The local MP4 stays in place until the existing preview confirms a matching duration and you choose **Replace local video**. YouTube may need time to process the upload before its preview works. Private videos may remain unavailable in Labatar's embedded player, so the local MP4 stays available until the video can be reviewed and linked.

To configure the app build, enable YouTube Data API v3 in a Google Cloud project, configure an External OAuth consent screen with the `youtube.upload` scope, and create an OAuth client of type **Desktop app**. Put its `client_id` and generated `client_secret` in `electron/youtube-client.json` as `clientId` and `clientSecret` before packaging. For local development, copy the downloaded Google Desktop OAuth JSON to `.dev/youtube-client.json` and start the app with `vp run electron:dev`; that file is ignored by Git and loaded only by the development launcher. Alternatively, supply both `LABATAR_YOUTUBE_CLIENT_ID` and `LABATAR_YOUTUBE_CLIENT_SECRET` when starting a development build. Google's token endpoint currently requires the generated secret for this Desktop client even when PKCE is used. Users do not enter OAuth credentials. The bundled Desktop client secret is extractable from the app and must not be treated as an access-control secret. Labatar uses PKCE, encrypts each user's account tokens in its local user data directory, and uploads directly to YouTube. In Google's Testing mode, add each user as a test user; their authorization expires after seven days. The catalog owner must also grant the user's Cloudflare Access email the separate **YouTube upload** permission at `/v1/editor/access`. This catalog permission gates the normal desktop workflow; a distributed Desktop OAuth client cannot enforce it against modified clients. Public distribution needs Google's applicable OAuth verification.

You can also upload outside Labatar and choose **Link YouTube video** to paste its URL. A YouTube icon appears on the recording card; in the recording details, click the icon to open the linked video. You can edit or remove the link later. The link is stored in the recording's local metadata.

A floating activity panel shows which recording is being saved, when game-start chapters are being added, and which clip is being created. For manual-chapter clips, it identifies the clip number and time range being encoded.

## Updates

Installed releases check GitHub Releases for updates when the app starts. You can also use **Help > Check for Updates...** in the native application menu. When an update is available, Labatar offers native Windows prompts to download and install it.

Updates are available for installed Windows builds. Development runs and unpacked test builds do not use the updater.

## Game artwork

The **Artwork** section in Settings decodes encoded files from `data_packages` inside your selected game folder into
character and support portraits—there is no separate artwork folder to choose. You should only
need to import them once, or again when a game update adds new characters or supports. If the
local portrait library has missing PNGs, Labatar shows a popup with a shortcut to the import button.
The reader handles the supported type-6 portraits without Python or a separate tool clone.
Imported art is saved under Electron user data, not in this repository.

## For contributors

Requirements:

- Windows
- Node.js 22 or newer
- Vite+ (`vp` CLI)

Install dependencies and start the development app:

```powershell
vp install --frozen-lockfile
vp run electron:dev
```

Run checks and build the production assets:

```powershell
vp check
vp test
vp run build
vp run electron:build
```

The production build packages the recording-analysis workflow and a Windows NSIS installer in `release/`. Run `vp env doctor` if setup or dependency behavior looks wrong. Vite+ uses the project's pnpm lockfile and package-manager version internally; release CI installs with pnpm on a clean Windows runner.

## Publishing a release

The version in `package.json` must match the tag being pushed. Stable releases use normal semantic versions, while beta builds use a semantic-version prerelease suffix such as `0.2.2-dev.0`.

For a beta release:

```powershell
# package.json: "version": "0.2.2-dev.0"
git add package.json
git commit -m "release: 0.2.2-dev.0"
git tag v0.2.2-dev.0
git push origin master --tags
```

For the stable release after beta testing:

```powershell
# package.json: "version": "0.2.2"
git add package.json
git commit -m "release: 0.2.2"
git tag v0.2.2
git push origin master --tags
```

Tags containing a prerelease suffix are published as GitHub prereleases. Beta installers use their own update channel, so stable installations do not receive beta updates automatically, while beta installations can receive later builds from the same channel. The workflow uploads all YAML update metadata so both stable and beta channels work with `electron-updater`.

To see cumulative installer downloads for every published version and a grand total, run:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\release-downloads.ps1
```

This reads GitHub's release-asset counts without changing system execution policy. It includes prereleases and combines separate release entries that share a version tag. Counts are downloads, not unique users or confirmed installs.

## Project status

Labatar is an unofficial community project and is not affiliated with or endorsed by Paramount, Avatar Studios, or the game’s developers.
