import { afterEach, describe, it, expect, vi } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { GET, POST, OPTIONS, DELETE } from "../src/routes/api/mcp/[...path].js";

const handlers: Record<string, (event: { request: Request }) => Promise<Response>> = {
  GET,
  POST,
  DELETE,
};

async function routeFetch(url: string | URL, init?: RequestInit) {
  const request = new Request(url, init);
  return handlers[request.method]({ request });
}

describe("Remote MCP endpoint", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each(["/api/mcp", "/api/mcp/sse"])("serves an MCP client at %s", async (path) => {
    vi.stubGlobal("fetch", async () => Response.json([]));
    const client = new Client({ name: "vitest-client", version: "1.0.0" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(`https://nikala.dev${path}`), { fetch: routeFetch })
    );

    const names = (await client.listTools()).tools.map((tool) => tool.name).sort();
    expect(names).toEqual([
      "get_component_code",
      "get_hook_code",
      "get_theme_css",
      "list_components",
      "list_hooks",
      "search_docs",
    ]);

    const theme = await client.callTool({
      name: "get_theme_css",
      arguments: { primary_color: "red" },
    });
    expect(JSON.stringify(theme.content)).toContain("--color-red-600");

    await client.close();
  });

  it("does not run filesystem tools remotely", async () => {
    const response = await routeFetch("https://nikala.dev/api/mcp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "install_component", arguments: { name: "button" } },
      }),
    });
    expect(await response.text()).toMatch(/not found/i);
  });

  it("rejects malformed bodies and unknown paths", async () => {
    const init = {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: "{",
    };
    expect((await routeFetch("https://nikala.dev/api/mcp", init)).status).toBe(400);
    expect((await routeFetch("https://nikala.dev/api/mcp/messages", init)).status).toBe(404);
  });

  it("does not offer a standalone event stream", async () => {
    const response = await routeFetch("https://nikala.dev/api/mcp/sse", {
      headers: { Accept: "text/event-stream" },
    });
    expect(response.status).toBe(405);
  });

  it("handles CORS preflight requests", async () => {
    const response = await OPTIONS();
    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(response.headers.get("access-control-allow-headers")).toContain("mcp-protocol-version");
  });
});
