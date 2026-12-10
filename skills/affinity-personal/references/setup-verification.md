# Setup and Verification (Windows)

Use this when Affinity is installed and running but the `affinity-personal`
tools are missing, or when `execute_script` fails in a fresh session.

## Endpoint facts verified on the source machine

- The Affinity desktop MCP server listens on IPv6 loopback only:
  `http://localhost:6767/sse` and `http://[::1]:6767/sse` respond;
  `http://127.0.0.1:6767/sse` does not.
- The MCP server must be enabled in Affinity Settings, and Affinity must stay
  running while the plugin is used.

Probe without the plugin:

```sh
curl -s -o /dev/null -m 4 -w "%{http_code}\n" -N http://localhost:6767/sse
```

`200` means the desktop server is up. `000` means Affinity is closed, its MCP
server is disabled in Settings, or the port changed.

## Order of checks

1. Is the port listening? Use the `curl` probe above, or on Windows:
   `netstat -ano | findstr 6767`.
2. Does the bridge start? Call `affinity_personal_status`. It returns the
   endpoint, connection state, reconnect count, and the live upstream tool
   names. A `connected: false` payload with an error string localizes the fault
   to Affinity, not to Qoder.
3. Does the tool list look right? Upstream tools are discovered dynamically from
   Affinity, so a compatible app update changes the list without a plugin
   update. The bridge adds only `affinity_personal_status` and
   `affinity_personal_reconnect`.
4. Raw connectivity works but Qoder shows no tools? Qoder may not hot-load a
   newly enabled MCP server into the current conversation. Restart Qoder or
   start a new chat before concluding the setup is broken.
5. `execute_script` fails right after a successful connection? The current MCP
   session may not have read `preamble`. The bridge loads it once per connection
   as a safety net; call `read_sdk_documentation_topic` with `filename:
   "preamble"` in the same session and retry.

Do not spend time opening Affinity document files from unusual locations during
setup checks; the verified local file access is Desktop-oriented, so copy an
asset to a temporary Desktop directory when a load/save test needs a real file.

## Offline checks

`npm run smoke` starts the bridge as a subprocess, lists its tools, calls
`affinity_personal_status`, and reads the `preamble` topic. It performs no
document changes. `npm run audit` additionally runs one read-only
`execute_script` against the current document and renders the spread and
selection; use it only when Affinity is open.
