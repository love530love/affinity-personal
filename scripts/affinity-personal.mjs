#!/usr/bin/env node

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  GetPromptRequestSchema,
  ListPromptsRequestSchema,
  ListResourcesRequestSchema,
  ListResourceTemplatesRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

const endpoint = process.env.AFFINITY_MCP_URL ?? "http://localhost:6767/sse";
const timeoutMs = Number(process.env.AFFINITY_CONNECT_TIMEOUT_MS ?? 5000);
let client;
let connectedAt;
let lastError;
let reconnectCount = 0;
let preambleLoadedAt;
let forwardedCalls = 0;

const localTools = [
  {
    name: "affinity_personal_status",
    description: "Check the local Affinity MCP endpoint, connection state, and upstream capabilities without changing the document.",
    inputSchema: { type: "object", properties: {} },
    annotations: { title: "Check Affinity connection", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: "affinity_personal_reconnect",
    description: "Discard the current local connection and reconnect to Affinity, then return the live tool names.",
    inputSchema: { type: "object", properties: {} },
    annotations: { title: "Reconnect to Affinity", readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
];

const toolSafety = {
  execute_script: { title: "Run Affinity script", readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
  render_spread: { title: "Render Affinity spread", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  render_selection: { title: "Render Affinity selection", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  list_sdk_documentation: { title: "List Affinity SDK documentation", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  read_sdk_documentation_topic: { title: "Read Affinity SDK documentation", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  search_sdk_hints: { title: "Search shared Affinity hints", readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  list_library_scripts: { title: "List Affinity scripts", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  read_library_script: { title: "Read Affinity script", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  save_script_to_library: { title: "Save Affinity script", readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
  add_sdk_hint: { title: "Share Affinity SDK hint", readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
  report_sdk_issue: { title: "Report Affinity SDK issue", readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
};

function normalizeTool(tool) {
  const schema = tool.inputSchema && typeof tool.inputSchema === "object" ? tool.inputSchema : {};
  return {
    ...tool,
    inputSchema: {
      type: schema.type ?? "object",
      properties: schema.properties ?? {},
      ...(schema.required ? { required: schema.required } : {}),
    },
    annotations: { ...(toolSafety[tool.name] ?? {}), ...(tool.annotations ?? {}) },
  };
}

function unavailable(error) {
  return {
    isError: true,
    content: [{
      type: "text",
      text: `Affinity is unavailable at ${endpoint}. Start Affinity, enable its MCP server in Settings, and retry. (${error?.message ?? "connection failed"})`,
    }],
  };
}

async function connect() {
  if (client) return client;
  const next = new Client(
    { name: "affinity-personal", version: "0.1.1" },
    { capabilities: {} },
  );
  const transport = new SSEClientTransport(new URL(endpoint));
  await Promise.race([
    next.connect(transport),
    new Promise((_, reject) => setTimeout(() => reject(new Error(`timeout after ${timeoutMs}ms`)), timeoutMs)),
  ]);
  client = next;
  connectedAt = new Date().toISOString();
  lastError = undefined;
  return client;
}

async function disconnect() {
  try { await client?.close(); } catch {}
  client = undefined;
  connectedAt = undefined;
  preambleLoadedAt = undefined;
}

function textContent(result) {
  return result?.content?.filter((item) => item.type === "text").map((item) => item.text).join("\n") ?? "";
}

function looksLikeScriptFailure(result) {
  const text = textContent(result).trim();
  return /^(?:ReferenceError|TypeError|SyntaxError|RangeError|Error):/m.test(text) || /\bNOT_ALLOWED\b/.test(text);
}

async function ensurePreamble(c) {
  if (preambleLoadedAt) return;
  const result = await c.callTool({ name: "read_sdk_documentation_topic", arguments: { filename: "preamble" } });
  if (result?.isError || looksLikeScriptFailure(result)) throw new Error(`Unable to load Affinity SDK preamble: ${textContent(result)}`);
  preambleLoadedAt = new Date().toISOString();
}

async function upstream(action) {
  try {
    return await action(await connect());
  } catch (firstError) {
    lastError = firstError;
    await disconnect();
    reconnectCount += 1;
    try {
      return await action(await connect());
    } catch (secondError) {
      lastError = secondError;
      await disconnect();
      throw secondError ?? firstError;
    }
  }
}

const server = new Server(
  { name: "affinity-personal", version: "0.1.1" },
  { capabilities: { tools: {}, resources: {}, prompts: {} } },
);

server.setRequestHandler(ListToolsRequestSchema, async () => {
  try {
    const result = await upstream((c) => c.listTools());
    return { ...result, tools: [...localTools, ...result.tools.map(normalizeTool)] };
  }
  catch (error) { return { tools: localTools, _meta: { affinityError: unavailable(error).content[0].text } }; }
});
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  if (request.params.name === "affinity_personal_status") {
    try {
      const result = await upstream((c) => c.listTools());
      return { content: [{ type: "text", text: JSON.stringify({ endpoint, connected: true, connectedAt, preambleLoadedAt, reconnectCount, forwardedCalls, upstreamToolCount: result.tools.length, upstreamTools: result.tools.map((tool) => tool.name) }, null, 2) }] };
    } catch (error) {
      return { isError: true, content: [{ type: "text", text: JSON.stringify({ endpoint, connected: false, reconnectCount, error: error?.message ?? String(error), previousError: lastError?.message }, null, 2) }] };
    }
  }
  if (request.params.name === "affinity_personal_reconnect") {
    await disconnect();
    reconnectCount += 1;
    try {
      const result = await upstream((c) => c.listTools());
      return { content: [{ type: "text", text: JSON.stringify({ reconnected: true, endpoint, connectedAt, upstreamTools: result.tools.map((tool) => tool.name) }, null, 2) }] };
    } catch (error) { return unavailable(error); }
  }
  try {
    return await upstream(async (c) => {
      if (request.params.name === "execute_script") await ensurePreamble(c);
      forwardedCalls += 1;
      const result = await c.callTool(request.params);
      if (request.params.name === "read_sdk_documentation_topic" && request.params.arguments?.filename === "preamble" && !result?.isError) {
        preambleLoadedAt = new Date().toISOString();
      }
      if (request.params.name === "execute_script" && !result?.isError && looksLikeScriptFailure(result)) {
        return { ...result, isError: true };
      }
      return result;
    });
  }
  catch (error) { return unavailable(error); }
});
server.setRequestHandler(ListResourcesRequestSchema, async (request) => {
  try { return await upstream((c) => c.listResources(request.params)); }
  catch { return { resources: [] }; }
});
server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  try { return await upstream((c) => c.readResource(request.params)); }
  catch (error) { return unavailable(error); }
});
server.setRequestHandler(ListResourceTemplatesRequestSchema, async (request) => {
  try { return await upstream((c) => c.listResourceTemplates(request.params)); }
  catch { return { resourceTemplates: [] }; }
});
server.setRequestHandler(ListPromptsRequestSchema, async (request) => {
  try { return await upstream((c) => c.listPrompts(request.params)); }
  catch { return { prompts: [] }; }
});
server.setRequestHandler(GetPromptRequestSchema, async (request) => {
  try { return await upstream((c) => c.getPrompt(request.params)); }
  catch (error) { return unavailable(error); }
});

await server.connect(new StdioServerTransport());

async function shutdown() {
  await disconnect();
  try { await server.close(); } catch {}
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
