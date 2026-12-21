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
