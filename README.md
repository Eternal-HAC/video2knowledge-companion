# Video2Knowledge Companion

Video2Knowledge Companion captures video transcripts in your notes. It can fetch public YouTube captions directly, or connect to a local Video2Knowledge service for YouTube and Bilibili transcription and optional DeepSeek summaries.

The plugin preserves user-authored content by writing generated text only inside controlled transcript and summary regions.

Install [Video2Knowledge Companion from Obsidian Community](https://community.obsidian.md/plugins/video-to-knowledge-companion). Version 0.10.3 requires Obsidian 1.7.2 or newer. If you installed 0.10.0 or earlier by hand, [disable the old copy first](#upgrading-from-the-old-plugin-id).

## What's new in 0.10.3

On Obsidian 1.13.0 and newer you can search for plugin settings, including **Timestamp interval** and **Test local service**. Earlier supported versions keep the existing settings tab. This update also validates YouTube caption links and stored preferences, improves error handling, and keeps task timers in the main window when you use a pop-out.

## Local task progress and recovery

The progress notice distinguishes checking the service, submitting a task and reading the result. Stopping during the service check sends no task. Once submission starts, the backend may continue even after you stop waiting.

If a read fails temporarily, the notice and status bar show the remaining retry time for a single task. Choose **Retry read** within 30 seconds to read that same task again. The button stays in place during the countdown. After the deadline, check the local service before starting another task.

## Confirming note changes

Before you fetch captions, transcribe locally or generate a summary, check the note path and whether the command will add or replace a section. Generating a summary may send transcript text to DeepSeek and incur API charges. Cancel to leave the note untouched. If the note changes during confirmation, review your edits and run the command again.

## Features

- Read a video URL from the current note's `source` or `url` Frontmatter field.
- Insert public YouTube captions into the current note.
- Keep the original upstream transcript side panel and legacy YouTube commands.
- Use a loopback-only Video2Knowledge service for local transcription.
- Test the local service identity and version from the plugin settings.
- Transcribe supported public YouTube and Bilibili videos through the local service.
- Preview Bilibili parts and explicitly choose which parts to process.
- Insert an optional detailed DeepSeek summary after the transcript.
- Update controlled transcript and summary regions without replacing surrounding note content.
- Use the companion Web Clipper template in `templates/` to create source-linked notes.

## Getting started

Choose **Stop waiting** to prevent a pending download from changing your note. A task already submitted to the local service may continue running.

1. Open a note and run **Insert YouTube transcript** from the command palette. Confirm the video link. Public YouTube captions work without the companion service.
2. For Bilibili or speech recognition, start the desktop service and open the plugin settings. Choose **Test connection** to check its identity and version. The result stays on screen until you edit the address or leave the page. A check times out after eight seconds. It does not test a speech model or a DeepSeek account.
3. Run **Insert video transcript using local service**. You can work on other notes while one local task runs for this note. Changing the target or its text stops the pending write.
4. If polling or downloading an existing task fails temporarily, choose **Retry read** within 30 seconds. The plugin repeats that read once, using the same task. It never resubmits a transcription or summary automatically. If submission was uncertain, check the local app before starting another paid task.

In the transcript panel, search for a phrase. **Enter** moves to the next matching block and **Shift+Enter** moves back. The arrow buttons wrap around at both ends. **Clear search** restores the full transcript. After reloading Obsidian, reopen a video from the command palette. The plugin reuses an empty, unpinned transcript panel in the selected sidebar when available.

## Commands

### Insert YouTube transcript

Fetches public YouTube captions directly. The URL is prefilled from the current note's Frontmatter, selected text, or clipboard, and can be edited before submission.

This command is available on desktop and mobile.

### Transcript panel

Open the panel from a selected YouTube URL or the URL prompt. Set **Every** to the number of lines you want per timestamp. Use a positive whole number. The panel saves your choice for future transcripts.

Search narrows the visible blocks. **Copy all** copies the current results as timestamped Markdown. Clicking a block, including a highlighted word, copies the whole block as plain text.

### Insert YouTube transcript using local ASR

Sends the selected YouTube URL to a Video2Knowledge service running on the same computer. This command requires the desktop app and a running local service.

### Insert video transcript using local service

Supports public YouTube and Bilibili URLs. For a multi-part Bilibili video, the plugin asks which parts to process before submitting the task.

This command requires the desktop app and a running local service.

Local-service commands show a persistent progress notice and the desktop status bar shows how many tasks are running. **Stop waiting** stops local polling and prevents late results from changing your note. Work already submitted to the backend may continue.

### Insert DeepSeek summary using local service

Requests a detailed Markdown note from the local service for a public YouTube or Bilibili video. Multi-part Bilibili videos use the same explicit part-selection flow as local transcription. The plugin sends an empty API-key field; credentials remain owned and resolved by the local service. The command never stores a DeepSeek key or Bilibili cookie in the plugin.

This command requires the desktop app, a running local service, and a DeepSeek account configured in that service. The service sends transcript content to DeepSeek for summarization. API usage may incur charges.

## Installation

### Community plugins

In the vault where you want to use the plugin, open **Settings → Community plugins → Browse**, search for **Video2Knowledge Companion** by Eternal-HAC, then choose **Install** and **Enable**. You can also open the [directory entry](https://community.obsidian.md/plugins/video-to-knowledge-companion) and choose **Add to Obsidian**. Check the destination vault before enabling the plugin.

For a first test, open a new note and run **Insert YouTube transcript** from the command palette. Confirm the note path and a public YouTube URL with captions. This check does not require a local service or a DeepSeek account.

### Upgrading from the old plugin ID

Version 0.10.1 changed the plugin ID from `video2knowledge-companion` to `video-to-knowledge-companion`. The GitHub repository name stayed the same. Obsidian can treat the two folders as separate plugins.

1. Finish or stop pending tasks. Note your language, timestamp interval, panel location and local service settings. Back up the old plugin folder, including `data.json` if present.
2. Disable the old copy **before** installing the new one. Keep its backup until you have verified the new installation. Leave only one copy enabled.
3. Install the current plugin and re-enter your preferences. The plugin does not migrate settings from the old folder automatically. Check custom hotkeys and reopen the transcript panel.
4. Verify a command in a test note. Existing transcript and summary markers are unchanged. You do not need to rewrite your notes.

### Manual release installation

Download `main.js`, `manifest.json` and `styles.css` from [one GitHub release](https://github.com/Eternal-HAC/video2knowledge-companion/releases/latest). The optional `video-to-knowledge-companion-<version>.zip` contains the same three files. Extract them directly into the following folder, using your vault's configuration directory if it differs from `.obsidian`.

```text
<your-vault>/.obsidian/plugins/video-to-knowledge-companion/
```

Restart or reload the app, then enable **Video2Knowledge Companion** under Community plugins.

### Development build

```bash
npm ci
npm audit --omit=dev --audit-level=moderate
npm audit --include=dev --audit-level=high
npm test -- --runInBand
npm run lint
npm run check-format
npm run build
npm run validate-release
```

The build creates the ignored `main.js` release asset in the repository root. See [Contributing](CONTRIBUTING.md) for test scope and reporting guidance.

## Controlled note regions

Transcripts are written between:

```markdown
<!-- YTranscript:start -->

...

<!-- YTranscript:end -->
```

Summaries are written between:

```markdown
<!-- YSummary:start -->

...

<!-- YSummary:end -->
```

Repeated commands update only the corresponding region. Ambiguous, duplicated, reversed, nested, or injected markers cause the write to stop without changing the note.

The `YTranscript` marker name is retained for compatibility with notes created by the upstream plugin and earlier development versions.

## Local service setup

The validated Windows companion is [Video2Knowledge-next](https://github.com/Eternal-HAC/Video2Knowledge-next). The shortest setup path is:

1. Download the Windows portable build from the [v1.4.2-v2k.1 release](https://github.com/Eternal-HAC/Video2Knowledge-next/releases/tag/v1.4.2-v2k.1).
2. Start the portable application and leave its local service running.
3. In Obsidian, open **Video2Knowledge Companion settings** and enter the loopback service URL.
4. Select **Test connection**. A successful check reports the service version without starting a transcription task.

The default URL is:

```text
http://127.0.0.1:8000
```

Only loopback HTTP endpoints are accepted. The plugin does not accept credentials in the URL and does not expose settings for Bilibili cookies or LLM keys.

If port 8000 is already occupied, the backend may select another local port. Enter the actual `127.0.0.1` port shown by the backend, then run **Test connection** again.

The first Whisper transcription may download a model and take longer than later runs. Keep the backend open while the plugin displays task progress. If you choose **Stop waiting**, you can check the task in Video2Knowledge. The plugin will ignore any late result.

Local service behavior, media downloads, model storage, provider configuration, and provider costs are managed by Video2Knowledge, outside this plugin.

### Validated compatibility

| Plugin baseline                        | Local service                                       | Validation                                                                                                     |
| -------------------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| 0.6.0 with v0.7 hardening (2026-10-23) | VideoToNo 1.4.2 / Video2Knowledge-next v1.4.2-v2k.1 | Health, YouTube subtitles, Whisper base ASR, public Bilibili single-part and explicit multi-part transcription |

The client validates the service identity and response shapes. It does not treat an arbitrary HTTP server on the configured port as compatible. Other backend versions may work, but are not part of the current verified matrix.

### Local service troubleshooting

- **URL is invalid**: use plain HTTP with `127.0.0.1`, `localhost`, or `[::1]`; credentials and remote hosts are rejected.
- **Cannot reach the service**: start Video2Knowledge, confirm its local port, then use **Test connection**.
- **Incompatible response**: confirm the port belongs to Video2Knowledge and use a validated backend version.
- **HTTP error**: inspect the backend application locally. The plugin intentionally shows only the status code and does not copy backend details into the note.
- **Task timed out or waiting was stopped**: the backend task may still be running. Check it in Video2Knowledge before submitting a duplicate paid summary request.
- **DeepSeek is not configured**: configure and test DeepSeek inside Video2Knowledge. The plugin never accepts or stores the API key.

## Network and privacy

The plugin has no telemetry or analytics.

Direct caption commands contact YouTube for player information and captions. Local commands contact the configured loopback Video2Knowledge service. Insert commands look for a URL in Frontmatter and editor text and write generated Markdown only to the note that initiated the command.

If the note and editor do not supply a URL, the insert command may read clipboard text once to prefill the confirmation dialog. It does not monitor the clipboard in the background. Denying clipboard access leaves the URL available for manual entry. Review the proposed URL before confirming. Cancel to skip the request and leave the note unchanged. In the panel, **Copy all** copies only the visible blocks and clicking a quote copies that block.

The plugin does not request your API keys, login cookies, tokens or saved browser credentials. DeepSeek requests and credentials are handled by the separately installed local service. Bilibili login-only, paid, private, and region-restricted content is outside the supported guarantee.

The direct YouTube transcript path uses public YouTube web and Innertube endpoints inherited from the upstream project. Its embedded public client identifier is part of the upstream implementation and is not a user API key.

## Platform support

| Capability                             | Desktop | Mobile |
| -------------------------------------- | ------- | ------ |
| Direct public YouTube transcript       | Yes     | Yes    |
| Transcript side panel                  | Yes     | Yes    |
| Local Video2Knowledge transcription    | Yes     | No     |
| Bilibili part selection                | Yes     | No     |
| DeepSeek summary through local service | Yes     | No     |

Local-service commands are desktop-only because they depend on a service running on the same computer.

## Web Clipper template

The repository includes an importable template under `templates/`. It stores the page URL in `source` and intentionally does not pre-create transcript markers or invoke an Interpreter.

## Release safety

CI blocks moderate or higher findings in production dependencies and high or critical findings across the full dependency tree. It also runs tests, lint, formatting, build, and release metadata validation. The release workflow is manual and requires an exact version matching `manifest.json`. It builds from `main`, does not edit source files, and does not create commits.

Obsidian downloads the three individual files. The ZIP is only for manual installation. For releases that provide GitHub build provenance, verify the downloaded files with the GitHub CLI. The 0.10.2 release predates this workflow change.

```bash
gh attestation verify main.js -R Eternal-HAC/video2knowledge-companion
gh attestation verify styles.css -R Eternal-HAC/video2knowledge-companion
```

## Attribution

[Łukasz Strzępek](https://github.com/lstrzepek) is the original author of [obsidian-yt-transcript](https://github.com/lstrzepek/obsidian-yt-transcript) and a contributor to Video2Knowledge Companion through the code inherited from that project. We retain the upstream MIT license, copyright notice, and Git history. See [UPSTREAM.md](UPSTREAM.md) for the baseline and [Eternal-HAC/video2knowledge-companion](https://github.com/Eternal-HAC/video2knowledge-companion) for the current project.

## License

MIT. See [LICENSE](LICENSE). The original upstream copyright notice is preserved.
