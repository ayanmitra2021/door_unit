# Deviations from SPEC.md

**Date:** 2026-12-03  
**Section:** §0 (Phase 0 tooling)  
**What the spec says:** Use `eslint` for linting (no specific version pinned).  
**What was done instead:** `eslint@9.x` was installed but npm flagged it as deprecated (latest available 9.39.5 is no longer supported per ESLint's own channel). `@eslint/js` and `@typescript-eslint/*` v8 were used with the flat-config format (`eslint.config.js`). Added `npm-run-all2` to run check steps serially — the `&&` operator in npm scripts fails on the owner's machine because `npm config get script-shell` returns `powershell` (PS 5.x), which doesn't support `&&`. `.npmrc` was tried but blocked by tool permissions; `run-s lint typecheck test` via `npm-run-all2` is cross-platform and works.  
**Reason:** System npm configured to use PowerShell as script shell. If the owner changes `npm config set script-shell pwsh` globally (PowerShell 7), the `&&` form would work, but `run-s` is safer and cross-platform.

---

**Date:** 2026-12-04  
**Section:** §1 (Phase 1 server skeleton)  
**What the spec says:** Install `better-sqlite3` as a production dependency alongside Fastify.  
**What was done instead:** `better-sqlite3` was deferred to Phase 2. Its native-build postinstall command (`prebuild-install || node-gyp rebuild`) uses the shell `||` operator, which PowerShell 5 rejects as a parse error — same root cause as the `&&` issue in Phase 0. `better-sqlite3` is not used until Phase 2 (auth/session storage). It will be added when needed, using `cmd.exe` as the script-shell for that one `npm install` invocation (or via Visual Studio Build Tools if a prebuilt binary is unavailable).  
**Reason:** PowerShell 5 `script-shell` incompatibility with native-module build scripts.

---

**Date:** 2026-12-04  
**Section:** §1 / ESLint config  
**What the spec says:** Lint all TypeScript sources.  
**What was done instead:** `packages/console/vite.config.ts` is excluded from ESLint via the `ignores` list. It is a build-tool configuration handled by Vite's own TypeScript pipeline, not the workspace-level `tsc --project` tree. Adding it to the root tsconfig would require pulling `vite` types into every package's type scope.  
**Reason:** ESLint's `@typescript-eslint/parser` with `parserOptions.project` rejects files not included in the named tsconfig.

---

Each entry follows this format:

**Date:** YYYY-MM-DD  
**Section:** e.g. §6.5  
**What the spec says:** ...  
**What was done instead:** ...  
**Reason:** ...
