## Summary

<!-- Briefly describe what this PR changes and why. Use Conventional Commits format for the PR title, e.g. feat(ui): ... or fix(sync): ... -->

## Related Issue

- Closes #

## Verification

- [ ] Syntax checks pass: `node --check bin/powertools-lan.mjs && node --check src/powertools-bridge.mjs && node --check src/watcher.mjs && node --check src/server.mjs && node --check public/app.js`
- [ ] Tested on Windows WebView2 floating widget and/or LAN browser (note DPI, Light/Dark theme, or Mini Mode if applicable)
- [ ] Strictly read-only: does **not** modify `agy-powertools` files or write to `plugin_data/agy-powertools`
- [ ] Zero third-party npm dependencies added to `package.json`
