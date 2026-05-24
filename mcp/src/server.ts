import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

// Tool group imports (added by tasks 9-12 as each group lands).
import * as staticChecks from "./tools/group-a-static.js";
import * as testTools from "./tools/group-b-tests.js";
import * as issueTools from "./tools/group-c-issue.js";
import * as uiTools from "./tools/group-d-ui.js";

export interface Tool {
  definition: {
    name: string;
    description: string;
    inputSchema: Record<string, unknown>;
  };
  handler: (args: unknown) => Promise<unknown>;
}

export const TOOLS: Record<string, Tool> = {};
for (const mod of [staticChecks, testTools, issueTools, uiTools]) {
  for (const tool of mod.tools) TOOLS[tool.definition.name] = tool;
}

const server = new Server(
  { name: "vscode-go-test", version: "0.1.0" },
  { capabilities: { tools: {} } },
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: Object.values(TOOLS).map((t) => t.definition),
}));

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const tool = TOOLS[req.params.name];
  if (!tool) {
    return {
      isError: true,
      content: [{ type: "text", text: `Unknown tool: ${req.params.name}` }],
    };
  }
  try {
    const result = await tool.handler(req.params.arguments ?? {});
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  } catch (e) {
    return {
      isError: true,
      content: [{ type: "text", text: `Tool error: ${(e as Error).message}` }],
    };
  }
});

const transport = new StdioServerTransport();
await server.connect(transport);
