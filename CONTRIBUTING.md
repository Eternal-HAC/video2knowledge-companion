# Contributing to Video2Knowledge Companion

## Report a problem

Open a [GitHub issue](https://github.com/Eternal-HAC/video2knowledge-companion/issues) with the plugin version, Obsidian version, operating system, command, steps, expected result and actual result. Indicate whether the local service was involved and include its version if known. Use a public video link and a synthetic note. For a community review finding, include the release and the finding ID from the [0.10.2 review](docs/community/0.10.2-review.md) when applicable.

Keep private notes, account details, keys, cookies, signed URLs, full logs and vault paths out of public reports. For sensitive problems, describe the impact without posting private data.

## Make a change

Use Node.js 22 as in CI. Run `npm ci` in a fresh checkout. Start with a focused regression test and mock external services. A normal test run needs no account or paid request.

- Keep direct YouTube captions independent of the optional desktop service. Keep local connections on loopback and credentials in the service.
- Preserve the initiating note, frontmatter and unrelated content. Test cancellation, late responses and conflicts for any change to note writes.
- For UI changes, check desktop and mobile visibility, settings on older hosts and keyboard behavior during text composition. Use a separate test vault and synthetic notes for manual checks.
- Preserve the MIT license and upstream attribution. Keep changes scoped and avoid committing generated bundles or vault data.

Run the [development checks](README.md#development-build) before opening a pull request. Include what changed, test results and any unverified host behavior. Distinguish mock results from tests in Obsidian or with real services.
