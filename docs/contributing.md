# Contributing

- Jira project: `SVSCAN` (Flatleaf). Every change has a ticket.
- Branches: `master` (releases), `develop` (integration), `qa`, `staging`, `release`.
- Work on `feature-SVSCAN-<n>` from `develop`. Commit as `SVSCAN-<n> #comment <summary>`.
- Pull request into `develop`. CI must be green on Ubuntu, Windows and macOS. Merge with a merge commit.
- Promote `develop` -> `qa` -> `staging` -> `release` -> `master`, one pull request per step.
- Only feature branches are deleted, after they merge.

## Checks

```
npm run typecheck && npm run lint && npm run format:check && npm test && npm run check:changelog
npm run android:debug
```

Android builds need JDK 21.

## Android release builds

Every Android release build after Flatleaf 1.0.0 must ship both, so that Play Console shows neither
warning:

1. **Deobfuscation file:** `minifyEnabled true` in the release build type. R8's mapping file then goes
   into the App Bundle by itself. Test the shrunk release build on a device before uploading.
2. **Native debug symbols:** `ndk { debugSymbolLevel "SYMBOL_TABLE" }` in the release build type, with
   the Android NDK installed (a download of about 750 MB; ask before installing it).
