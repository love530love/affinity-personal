# Changelog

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
