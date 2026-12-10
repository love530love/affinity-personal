import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const transport = new StdioClientTransport({
  command: process.execPath,
  args: [new URL("./affinity-personal.mjs", import.meta.url).pathname.replace(/^\/(.:)/, "$1")],
  env: { ...process.env, AFFINITY_MCP_URL: process.env.AFFINITY_MCP_URL ?? "http://localhost:6767/sse" },
});
const client = new Client({ name: "affinity-personal-audit", version: "0.1.1" }, { capabilities: {} });

function summarize(result) {
  return {
    isError: result?.isError ?? false,
    blocks: result?.content?.map((block) => ({ type: block.type, textLength: block.type === "text" ? block.text.length : undefined, mimeType: block.mimeType })) ?? [],
  };
}

function textOf(result) {
  return result?.content?.filter((block) => block.type === "text").map((block) => block.text).join("\n") ?? "";
}

try {
  await client.connect(transport);
  const toolResult = await client.listTools();
  const upstreamTools = toolResult.tools.filter((tool) => !tool.name.startsWith("affinity_personal_"));
  const report = {
    timestamp: new Date().toISOString(),
    tools: toolResult.tools,
    checks: {},
  };

  for (const filename of ["preamble"]) {
    const docResult = await client.callTool({ name: "read_sdk_documentation_topic", arguments: { filename } });
    report.checks[`documentation:${filename}`] = summarize(docResult);
    report.checks[`documentation:${filename}`].response = textOf(docResult);
  }
  report.checks.list_sdk_documentation = summarize(await client.callTool({ name: "list_sdk_documentation", arguments: {} }));
  report.checks.list_library_scripts = summarize(await client.callTool({ name: "list_library_scripts", arguments: {} }));
  report.checks.status = summarize(await client.callTool({ name: "affinity_personal_status", arguments: {} }));

  const inspection = await client.callTool({
    name: "execute_script",
    arguments: {
      script: `const { Document } = require('/document'); const doc = Document.current; console.log(JSON.stringify({ hasDocument: !!doc, sessionUuid: doc ? doc.sessionUuid : null }));`,
    },
  });
  report.checks.execute_script_read_only = summarize(inspection);
  report.checks.execute_script_read_only.response = textOf(inspection);

  let documentInfo;
  try { documentInfo = JSON.parse(textOf(inspection)); } catch {}
  if (documentInfo?.sessionUuid) {
    report.checks.render_spread = summarize(await client.callTool({
      name: "render_spread",
      arguments: { document_session_uuid: documentInfo.sessionUuid, spread_index: 0 },
    }));
    report.checks.render_selection = summarize(await client.callTool({
      name: "render_selection",
      arguments: { document_session_uuid: documentInfo.sessionUuid },
    }));
  } else {
    report.checks.render_spread = { skipped: true, reason: "No current document session UUID" };
  }

  const expectedFailure = await client.callTool({ name: "execute_script", arguments: { script: "MissingAffinitySymbol.forAudit();" } });
  report.checks.script_error_normalization = summarize(expectedFailure);

  report.checks.reconnect = summarize(await client.callTool({ name: "affinity_personal_reconnect", arguments: {} }));

  console.log(JSON.stringify(report, null, 2));
} finally {
  await client.close();
}
