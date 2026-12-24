# Scholaris APK releases

## One-time signing setup

**For existing installs, reuse the original signing key.** Android checks the [signing certificate](https://developer.android.com/studio/publish/app-signing#considerations) before accepting an update. Compare the SHA-256 certificate fingerprint from `keytool -list -v -keystore "$HOME/.android/scholaris-release.jks"` with `apksigner verify --print-certs public/downloads/Scholaris.apk` if that is your previous APK. Use the matching alias and passwords. Back up the key and passwords securely outside Git.

Only for a new signing identity, run this once with a JDK. Choose a store password and a key password at the prompts. Pressing Enter at the key password prompt reuses the store password.

```sh
keytool -genkeypair -v -storetype JKS -keystore "$HOME/scholaris-release.jks" -alias scholaris -keyalg RSA -keysize 3072 -validity 10000
```

## Configure GitHub

In **Settings → Secrets and variables → Actions → New repository secret**, add these four secrets. For an existing key, substitute its path and alias in the commands.

| Name | Value |
| --- | --- |
| `SIGNING_KEY_BASE64` | Base64 of the entire keystore, in one line |
| `KEYSTORE_PASSWORD` | Store password |
| `KEY_ALIAS` | Signing alias, e.g. `scholaris` |
| `KEY_PASSWORD` | Key password, even if identical to the store password |

To encode and set the first secret directly, run the appropriate command from this checkout with GitHub CLI authenticated. To use the GitHub UI instead, omit the final pipe to `gh secret set SIGNING_KEY_BASE64` and copy the output privately.

```bash
# Linux
base64 -w 0 "$HOME/scholaris-release.jks" | gh secret set SIGNING_KEY_BASE64

# macOS
base64 -i "$HOME/scholaris-release.jks" | tr -d '\n' | gh secret set SIGNING_KEY_BASE64
```

```powershell
# Windows PowerShell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$HOME\scholaris-release.jks")) | gh secret set SIGNING_KEY_BASE64
```

Set the remaining values through the GitHub UI or these interactive commands.

```sh
gh secret set KEYSTORE_PASSWORD
gh secret set KEY_ALIAS
gh secret set KEY_PASSWORD
```

Use a **public releases repository** so Android can download both files without credentials. The workflow defaults to the source repository. For private source, create a public release repo, pass `-PupdatesRepo=OWNER/PUBLIC_REPO` in CI and local builds, and use that same repo for the metadata generator's `GITHUB_REPOSITORY` value (change the script to use a separate variable). Set the release action's `repository` and `token` inputs to the public repo and a secret with contents write access there. Replace `target_commitish` with its default branch. Keep credentials out of the APK and supply public-safe release notes.

## Publish and verify

1. Enable Actions and push a code change to `main`, or run **Actions → Release Scholaris APK → Run workflow**. Manual runs accept `release_notes` and `force_update`. Docs-only pushes are skipped. Runs use version name `1.0.N` and build code `2 + N`. Android and Scholaris compare build codes, so build 3 supersedes local `1.1.0` build 2.
2. Check the [latest metadata](https://github.com/SUJOYDUTTA34/ONLINE-ASSIGNMENT-SUBMISSION/releases/latest/download/version.json) and download its APK. Compare `sha256` with `sha256sum Scholaris-v1.0.1.apk` or PowerShell `Get-FileHash .\Scholaris-v1.0.1.apk -Algorithm SHA256`, adjusting the version.
3. Install the first updater-enabled release once on a test device. Older copies lack this checker. Publish another run and open the dashboard or **Settings → Check for Updates**. Try canceling an optional download, retry, allow installs for Scholaris if prompted, then confirm the Android installer. Check the build number after reopening.

For a clean local build use Node 24+, JDK 21 and Android SDK 37. Run `npm ci`, `npm run mobile:build`, then `cd android` and `./gradlew assembleDebug :app:testDebugUnitTest` (Windows `.\gradlew.bat assembleDebug :app:testDebugUnitTest`). Local release builds accept `android/keystore.properties` or `RELEASE_STORE_FILE` (absolute or relative to `android/`), `RELEASE_STORE_PASSWORD`, `RELEASE_KEY_ALIAS` and `RELEASE_KEY_PASSWORD` as environment variables or Gradle properties.
