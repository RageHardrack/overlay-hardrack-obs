## Summary

One or two English sentences: what this change does and why.

## Changes

- Bullet list of the user-visible or operational changes, in English.
- Reference the issues this closes (`Closes #123`).

## Release checklist

Fill this in only for `dev → main` and `hotfix/* → main` release PRs. Ordinary
feature and fix PRs land in `dev` and skip it.

- [ ] `CHANGELOG.md`: the `[Unreleased]` entries are moved under a new
      `## [X.Y.Z] - YYYY-MM-DD` heading (Keep a Changelog groups, English
      entries, semantic version).
- [ ] `## Resumen (ES)` below is filled with the neutral Spanish summary.

The new version becomes the Git tag, the GitHub Release and the image tag
`ghcr.io/ragehardrack/overlay-hardrack-obs:vX.Y.Z` (plus `:latest`).

## Resumen (ES)

<!--
Neutral Spanish summary of this release. The Discord bot publishes exactly this
section as the changelog message when the release PR is merged, so write it for
family and friends, not for reviewers: what is new and what changes for them.
Keep it empty only for PRs that are not a release.
-->
