---
name: affinity-personal
description: Operate the user's locally running Affinity desktop app through its built-in MCP server for document scripting, previews, SDK documentation, and reusable script-library workflows. Use when the user asks to inspect or change an Affinity document, create a poster or layout, or render an Affinity spread.
---

# Affinity Personal

Use this skill whenever the user asks to inspect or change an Affinity document.

## Required workflow

1. Call `affinity_personal_status` to confirm Affinity is running, MCP is enabled, and inspect the live upstream tool list.
2. Before every fresh scripting session, call `read_sdk_documentation_topic` for `preamble`.
3. Check whether Settings, export dialogs, progress dialogs, or other modal windows obstruct the document. Ask the user to close a modal when MCP cannot safely do so. Never treat an obstructed desktop screenshot as final visual verification.
4. Inspect the current document and use SDK documentation or hints before inventing APIs.
5. Keep scripts small and bounded. Do not save, close, export, overwrite files, or report an SDK issue unless the user explicitly requests it.
6. Render the affected spread or selection before and after meaningful visual edits.
7. For versioned creative work, create a new filename and preserve previous source, preview, and Affinity files.

The bridge automatically loads `preamble` before the first `execute_script` call on each connection as a safety net. The agent must still read it because the content contains current SDK rules needed to write correct code.

Use explicit SDK imports such as `const { Document } = require('/document')`; do not assume SDK classes exist as globals. Scripts return useful diagnostics through `console.log()`, not JavaScript `return` values.

Treat an MCP response containing `ReferenceError`, `TypeError`, `SyntaxError`, `RangeError`, a generic leading `Error:`, or `NOT_ALLOWED` as a failed script even if the upstream server omits `isError`.

## Hard layout constraints

Dimensions, aspect ratio, and orientation in the user's request are acceptance criteria, not stylistic suggestions.

Before creating a document:

1. Normalize the requested dimensions into explicit `width` and `height` values.
2. For landscape or horizontal output, require `width > height`.
3. For portrait or vertical output, require `height > width`.
4. For square output, require `width === height`.
5. If the named orientation contradicts the supplied dimensions, stop and clarify instead of guessing.

After creating or resizing a document:

1. Query the actual document or spread dimensions from Affinity; do not trust only the values passed to the creation call.
2. Return the measured width, height, and computed orientation in the tool result.
3. If measured orientation or dimensions do not match the request, correct the document and measure again.
4. Render the full spread and visually verify that the image bounds have the same orientation.
5. Never claim completion when the measurement assertion or render verification fails.

For a request such as `600 x 240 px landscape`, the minimum acceptance assertion is equivalent to:

```text
actualWidth == 600
actualHeight == 240
actualWidth > actualHeight
```

Do not infer orientation from the apparent rotation of text or objects. Verify the actual canvas/spread bounds.

`render_spread` returns a clean document render and is the authoritative visual check for document content. A desktop screenshot is supplemental: it can reveal modal windows and UI state, but it is not a substitute for the clean MCP render.

## Completion report

Every document-creation result must state:

- requested dimensions and orientation;
- measured Affinity dimensions and computed orientation;
- whether a modal obstructed verification;
- whether the final full-spread render was inspected;
- saved filename, only if saving was requested and confirmed.

## Local connection

The bridge forwards MCP traffic to the Affinity desktop endpoint, `http://localhost:6767/sse`, overridable with `AFFINITY_MCP_URL`. It adds local status and reconnect tools, holds no vendor or enterprise credentials, and does not bypass Affinity licensing. All document capabilities and permissions come from the user's installed Affinity desktop app.

If the connection drops, the bridge reconnects once automatically per call; use `affinity_personal_reconnect` to force a fresh connection and read the live upstream tool names. See [setup and verification](references/setup-verification.md) when the server appears disconnected.

## Privacy

Prefer local SDK documentation and local script-library tools. Do not use hint-sharing or issue-reporting tools unless the user explicitly asks to send information outside the machine.

Treat `search_sdk_hints`, `add_sdk_hint`, and `report_sdk_issue` as open-world operations. Searching reads shared remote knowledge; adding hints and reporting issues send information outside the machine. Obtain explicit user intent before either outbound write.
