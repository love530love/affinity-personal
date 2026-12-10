# Affinity Personal

Control the Affinity desktop app that is already running on your machine from
Qoder. The plugin is a thin, local stdio MCP bridge: it discovers whatever tool
list your installed Affinity exposes and forwards to it, then adds a few
guarantees the raw connector does not give you.

It is a Qoder plugin (one Skill plus an MCP server) that also runs as a
standalone stdio MCP server.

## Why this shape

Pointing an agent straight at the app's MCP endpoint works until the connection
drops mid-task, or a script fails and the failure text is reported as a
`document is ready`, or the agent invents an SDK call because it never read the
`preamble`. The bridge closes those gaps:

- **Dynamic discovery, no frozen catalog.** Upstream tools are read from Affinity
  at connect time, so a compatible app update changes the tool list without a
  plugin update. Nothing proprietary is embedded here.
- **Connection health is a tool, not a guess.** `affinity_personal_status`
  returns the endpoint, connect time, reconnect count, forwarded call count, and
  live upstream tool names; `affinity_personal_reconnect` forces a fresh
  connection. A dropped desktop connection is retried once per call
  automatically.
- **`preamble` is enforced.** Before the first `execute_script` on each new
  connection the bridge loads the SDK preamble, so scripts are written against
  the current SDK rules instead of memory.
- **Script failures stay failures.** If upstream returns
  `ReferenceError`, `TypeError`, `SyntaxError`, `RangeError`, a leading `Error:`,
  or `NOT_ALLOWED` without setting `isError`, the bridge sets it. A bad script
  cannot look like a success.
- **Read/write boundaries are explicit.** Every upstream tool gets normalized
  JSON Schema plus `readOnlyHint` / `destructiveHint` / `openWorldHint`
  annotations, so the hints and issue-reporting tools that leave the machine are
  visibly open-world.

## Contents

| Path | Purpose |
| --- | --- |
| `scripts/affinity-personal.mjs` | stdio MCP server: SSE forward to Affinity, local status/reconnect tools, preamble enforcement, error normalization |
| `scripts/smoke-test.mjs` | starts the bridge as a subprocess, lists tools, reads `preamble`; no document changes |
| `scripts/capability-audit.mjs` | fuller probe: one read-only `execute_script`, spread/selection render, reconnect check |
| `skills/affinity-personal/SKILL.md` | the workflow Qoder loads, including the hard dimension/orientation checks |
| `skills/affinity-personal/references/setup-verification.md` | Windows connection triage |
| `node_modules/` | vendored runtime dependency, see [Dependencies](#dependencies) |

## Requirements

- **Affinity** (Designer, Photo, or Publisher) installed locally, running, with
  its MCP server enabled in Settings. Verified against the desktop server on
  `http://localhost:6767/sse`.
- **Node.js** 22 or later for standalone runs. Qoder starts the server with its
  bundled runtime through `${QODER_NODE_RUNTIME}`.

## Setup

1. Install a compatible Affinity desktop version and open it.
2. Enable the MCP server in Affinity Settings.
3. Keep Affinity running while using the plugin.
4. Install or enable this plugin in Qoder. No `npm install` is needed; the
   dependency is vendored.

The endpoint defaults to `http://localhost:6767/sse` and is overridable with
`AFFINITY_MCP_URL`; the connect timeout defaults to 8 seconds through
`AFFINITY_CONNECT_TIMEOUT_MS` (5 seconds if unset). The desktop server binds
IPv6 loopback, so `http://[::1]:6767/sse` also works and `http://127.0.0.1:6767/sse`
does not.

## Using it alongside a direct Affinity connector

If Qoder already has a hand-written MCP entry pointing at the Affinity URL
(server named something like `affinity`), both it and this plugin expose the
same upstream tools. Nothing breaks, but the tool list doubles and the direct
one loses status, reconnect, preamble enforcement, and error normalization.
Disable the direct entry once this plugin is enabled.

## Dependencies

`@modelcontextprotocol/sdk` is committed under `node_modules/` on purpose: Qoder
copies the plugin into its cache and never runs an install step, so a
declaration-only dependency would produce a server that cannot start. Build
ignores in `.gitignore` are root-anchored (`/build/`, `/dist/`) for the same
reason — an unanchored `dist/` pattern silently excludes the vendored SDK build
output. To refresh the vendored tree after a version bump, run
`npm install` and commit the result.

Every `resolved` URL in the lockfiles names `registry.npmjs.org`, so a source
build fetches tarballs from npm itself rather than a regional mirror.

## Checks

```sh
npm run check   # syntax-parse all three scripts
npm run smoke   # live bridge: tool list, status, preamble (no document changes)
npm run audit   # adds one read-only execute_script and two renders
```

## Legal boundary

This is an independent, generic MCP transport bridge written for personal use.
It contains no vendor extension code, artwork, trademarks, authentication, or
enterprise services, and it does not bypass Affinity product licensing or
permissions. Every document capability comes from the user's own installed
Affinity app.

## Provenance

Ported from a private Codex plugin of the same name
(`0.1.0+codex.20260713030048`). See [CHANGELOG.md](CHANGELOG.md) for the exact
manifest, runtime, and default-endpoint differences introduced by the port.

Two Codex-side companions were deliberately not packaged:

- The editable-poster workflow Skill, because it is written against one private
  repository's versioned asset folders and its `tools/affinity-mcp/*.mjs` HTML
  handoff helpers. Those scripts live in that repository, not here, and their
  behavior was not validated for a general install. The dimension, orientation,
  and render-verification rules that workflow depend on are kept in
  `skills/affinity-personal/SKILL.md`.
- The Codex setup notes, rewritten instead of copied: this plugin has no
  `config.toml` block and no vendor extension path to point at, so the Windows
  triage lives in `skills/affinity-personal/references/setup-verification.md`.
