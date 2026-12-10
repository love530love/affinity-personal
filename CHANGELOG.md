# Changelog

## 0.1.1

Lockfile hygiene. No bridge, discovery, annotation, or preamble behavior changed.

### Changed

- All 93 `resolved` URLs in `package-lock.json` and `node_modules/.package-lock.json`
  named `registry.npmmirror.com`, a regional mirror carried over from the machine the
  Codex plugin was built on. They now name `registry.npmjs.org`, so a source build with
  `npm ci` fetches tarballs from npm itself. `integrity` hashes are content digests and
  were left untouched.
- Version strings in `.qoder-plugin/plugin.json`, `package.json`, both lockfiles, the
  server, and both check scripts.

### Verified

- `npm run check` parses all three scripts.
- The vendored tree is fully committed: `git ls-files node_modules | wc -l` equals the
  on-disk file count (3507), including `@modelcontextprotocol/sdk/dist`.
- Starting the server from this checkout answers `tools/list` with
  `affinity_personal_status` and `affinity_personal_reconnect`.

### Not verified

- Upstream tool forwarding, `preamble` enforcement, and the error normalization path,
  because Affinity was not running (`http://localhost:6767/sse` refused). `npm run
  smoke` reported the honest failure state: `connected: false`, `reconnectCount: 2`,
  `connect ECONNREFUSED ::1:6767` / `127.0.0.1:6767`. Start Affinity with its MCP server
  enabled and re-run `npm run smoke` to exercise the forwarded surface.

## 0.1.0

Public Qoder plugin port of the personal Codex plugin `affinity-personal`
`0.1.0+codex.20260713030048`. Bridge behavior, upstream tool discovery, local
tool names, safety annotations, and preamble normalization are unchanged.

### Changed

- Manifest moved from `.codex-plugin/plugin.json` to `.qoder-plugin/plugin.json`;
  the Codex `interface` block (display metadata, category, capability list,
  default prompt) is dropped because Qoder does not load it. Its layout,
  modal-window, and final-render rules now live in `skills/affinity-personal/SKILL.md`.
- `.mcp.json` starts the server with `${QODER_NODE_RUNTIME}` and
  `${QODER_PLUGIN_ROOT}` instead of a bare `node` on `PATH`, so the plugin does
  not depend on the user's Node installation.
- The built-in fallback endpoint became `http://localhost:6767/sse`. The Codex
  copy defaulted to `http://127.0.0.1:6767/sse`, which never answers on the
  verified machine because the Affinity desktop server binds IPv6 loopback only;
  the old value was masked by `.mcp.json` always setting `AFFINITY_MCP_URL`.
- `skills/affinity-personal/references/setup-verification.md` rewrites the Codex
  memory skill `affinity-mcp-codex-setup` for Qoder: no machine-specific
  connector path, no `config.toml` block, restart guidance pointed at Qoder.

### Added

- Vendored `node_modules/` (the MCP SDK) so an installed plugin copy starts
  without `npm install`; `.gitignore` keeps build-output patterns
  root-anchored so vendored `dist/` directories are committed.
- `package.json` scripts: `check`, `start`, `smoke`, `audit`.
- `CHANGELOG.md`, `.gitattributes`, and the port README.
