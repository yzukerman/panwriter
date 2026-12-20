# Signed macOS builds

The fork's **Signed macOS release** workflow is manually dispatched from
`master`. It builds an Apple Silicon (ARM64) DMG without publishing a GitHub
release. Download the resulting installer from the run's artifacts.

Configure these repository Actions secrets before running:

| Secret | Value |
| --- | --- |
| `MAC_CSC_LINK` | Base64-encoded Developer ID Application `.p12`, including its private key |
| `MAC_CSC_KEY_PASSWORD` | Password protecting the `.p12` |
| `APPLE_ID` | Developer account email |
| `APPLE_APP_SPECIFIC_PASSWORD` | Apple app-specific password for notarization |
| `APPLE_TEAM_ID` | Developer membership Team ID |

The workflow requires all credentials, signs using the imported certificate,
notarizes and staples the app through electron-builder, and verifies the
signature, Team ID, stapled ticket and Gatekeeper assessment before uploading.
The app inside the DMG carries the notarization ticket. Test the downloaded
DMG on a Mac before distributing it; a successful CI assessment does not replace
an installation test. A normal first-launch Internet download confirmation may
still appear.

Secrets are supplied only to the signing step, and this workflow runs only on
the fork's `master` branch. Review changes merged to that branch before running
it. Ordinary pull-request builds continue using the ad-hoc configuration.
Never commit certificates, private keys or passwords.
