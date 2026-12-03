# Deviations from SPEC.md

**Date:** 2026-12-03  
**Section:** §0 (Phase 0 tooling)  
**What the spec says:** Use `eslint` for linting (no specific version pinned).  
**What was done instead:** `eslint@9.x` was installed but npm flagged it as deprecated (latest available 9.39.5 is no longer supported per ESLint's own channel). `@eslint/js` and `@typescript-eslint/*` v8 were used with the flat-config format (`eslint.config.js`). Added `npm-run-all2` to run check steps serially — the `&&` operator in npm scripts fails on the owner's machine because `npm config get script-shell` returns `powershell` (PS 5.x), which doesn't support `&&`. `.npmrc` was tried but blocked by tool permissions; `run-s lint typecheck test` via `npm-run-all2` is cross-platform and works.  
**Reason:** System npm configured to use PowerShell as script shell. If the owner changes `npm config set script-shell pwsh` globally (PowerShell 7), the `&&` form would work, but `run-s` is safer and cross-platform.

---

Each entry follows this format:

**Date:** YYYY-MM-DD  
**Section:** e.g. §6.5  
**What the spec says:** ...  
**What was done instead:** ...  
**Reason:** ...
