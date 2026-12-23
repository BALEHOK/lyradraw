import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { batchSchema, type DocumentSession } from "../contracts/model";

export function createMcp(session: DocumentSession, writable: boolean) {
  const server = new McpServer({ name: "LyraDraw", version: process.env.LYRADRAW_RELEASE_VERSION ?? "dev" });
  server.registerTool("read_project", {
    description: "Read the open project, including revision, diagrams, blocks, coordinates, frames and links. A block's system ID points to its nested diagram. Frames are independent background rectangles. By default, each link points toward its destination.",
    annotations: { readOnlyHint: true },
    inputSchema: {},
  }, async () => {
    const { project, revision } = session.snapshot();
    return { content: [{ type: "text", text: JSON.stringify({ revision, project }) }] };
  });
  if (writable) server.registerTool("apply_changes", {
    description: "Edit the open project in one undo step. Read first. Use IDs from the project and unique new IDs. Blocks are 206×112. Extend creates a connected block. Reconnect moves one end of an existing arrow. System creates a child diagram. deleteSubsystem deletes all nested contents but keeps the block and its arrows. Removing a system deletes the block and its contents. Changes stay in memory until the user saves.",
    inputSchema: { revision: z.number().int().nonnegative(), commands: batchSchema },
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  }, async ({ revision, commands }) => {
    const next = session.dispatch(commands, revision);
    return { content: [{ type: "text", text: JSON.stringify({ revision: next.revision }) }] };
  });
  return server;
}

// Each HTTP request owns its transport. The document session outlives requests.
export async function handleMcp(session: DocumentSession, write: boolean,
  ...args: Parameters<StreamableHTTPServerTransport["handleRequest"]>) {
  const server = createMcp(session, write);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  try {
    await server.connect(transport);
    await transport.handleRequest(...args);
  } finally {
    await server.close();
  }
}
