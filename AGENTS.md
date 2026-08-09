# ccgo Infinite Canvas Adapter Agent Guide

## Objective

Install and validate this small adapter against an official Infinite Canvas source tree. Do not turn the adapter into a long-lived fork and do not copy unrelated upstream source into this repository.

## Required workflow

1. Identify the official Infinite Canvas target directory.
2. Run `node scripts/install.mjs <target-directory>` from this adapter repository.
3. Run `node scripts/check.mjs <target-directory>`.
4. In `<target-directory>/web`, use the package manager documented by Infinite Canvas and run its production build.
5. Verify that a fresh first launch automatically shows the ccgo Adobe, Azure and Gemini channels, then tell the user to enter keys manually in the UI. The root JSON is only a recovery template.

## Safety rules

- Never request, read, print, store or commit the user's API Key.
- Never add an API Key to the public configuration template.
- Do not bypass a failed installer preflight by editing upstream anchors blindly.
- If installation reports an upstream structure change, stop and report the Infinite Canvas version and exact error.
- Do not replace the official project with a bundled ccgo fork.
- Keep `.club` as the default endpoint; `.com` is the fallback endpoint.
- Do not reintroduce `response_format` into ccgo asynchronous image requests.
- Preserve separate Adobe, Azure and Gemini channels.
- Never overwrite persisted channels or credentials. Automatic initialization is limited to a fresh store or the untouched official empty default channel.

## Adapter validation

Run these commands in this repository after modifying the adapter:

```bash
npm test
npm run check:config
npm run check:checksums
```

The installer is intended to be idempotent and reversible. Test both repeated installation and `scripts/uninstall.mjs` when changing patch logic.
