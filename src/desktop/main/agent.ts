import { createServer, type Server } from "node:http";
import { randomBytes } from "node:crypto";
import { handleMcp } from "../../mcp/server";
import type { Access, DocumentSession, McpStatus } from "../../contracts/model";

export class AgentEndpoint {
  private server?: Server;
  private status: McpStatus = { access: "off" };

  stop() {
    this.server?.close();
    this.server?.closeAllConnections();
    this.server = undefined;
    this.status = { access: "off" };
  }

  async configure(session: DocumentSession, access?: Access): Promise<McpStatus> {
    if (access === undefined || access === this.status.access) return this.status;
    this.stop();
    if (access === "off") return this.status;
    if (access !== "edit" && access !== "read") throw new Error("Invalid access mode.");
    const token = randomBytes(32).toString("hex");
    const server = createServer(async (request, response) => {
      const deny = (code: number) => { response.writeHead(code).end(); };
      if (request.url !== "/mcp") return deny(404);
      if (request.headers.origin || request.headers.host !== host) return deny(403);
      if (request.headers.authorization !== "Bearer " + token) return deny(401);
      if (request.method !== "POST") {
        response.setHeader("Allow", "POST");
        return deny(405);
      }
      try {
        const chunks: Buffer[] = [];
        let size = 0;
        for await (const chunk of request) {
          size += chunk.length;
          if (size > 1024 * 1024) return deny(413);
          chunks.push(chunk);
        }
        if (this.server !== server) return deny(403);
        const body = JSON.parse(Buffer.concat(chunks).toString());
        await handleMcp(session, access === "edit", request, response, body);
      } catch {
        if (!response.headersSent) deny(400);
        else response.end();
      }
    });
    this.server = server;
    let host = "";
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    const address = server.address();
    if (this.server !== server || !address || typeof address === "string") {
      server.close();
      throw new Error("Could not start the local MCP server.");
    }
    host = "127.0.0.1:" + address.port;
    this.status = { access, token, url: "http://" + host + "/mcp" };
    return this.status;
  }
}
