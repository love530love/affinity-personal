import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const transport = new StdioClientTransport({
  command: process.execPath,
  args: [new URL("./affinity-personal.mjs", import.meta.url).pathname.replace(/^\/(.:)/, "$1")],
  env: { ...process.env, AFFINITY_MCP_URL: process.env.AFFINITY_MCP_URL ?? "http://localhost:6767/sse" },
});
const client = new Client({ name: "affinity-personal-smoke-test", version: "0.1.1" }, { capabilities: {} });

try {
  await client.connect(transport);
  const listed = await client.listTools();
  const status = await client.callTool({ name: "affinity_personal_status", arguments: {} });
  const preamble = await client.callTool({ name: "read_sdk_documentation_topic", arguments: { filename: "preamble" } });
  console.log(JSON.stringify({
    tools: listed.tools.map((tool) => tool.name),
    status,
    preamble: { isError: preamble.isError ?? false, contentBlocks: preamble.content?.length ?? 0, textLength: preamble.content?.filter((item) => item.type === "text").reduce((sum, item) => sum + item.text.length, 0) ?? 0 },
  }, null, 2));
} finally {
  await client.close();
}
