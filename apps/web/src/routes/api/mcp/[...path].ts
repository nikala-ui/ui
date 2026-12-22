import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createNikalaMcpServer } from "@nikala-ui/mcp/server";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Accept, Authorization, mcp-session-id, mcp-protocol-version, last-event-id",
};

/** "/api/mcp/sse" is the previously documented URL and stays available for existing configs. */
const MCP_PATHS = new Set(["/api/mcp", "/api/mcp/sse"]);

function getPathname(request: Request): string {
  return new URL(request.url).pathname.replace(/\/+$/, "");
}

function methodNotAllowed(): Response {
  return new Response("Method Not Allowed", {
    status: 405,
    headers: { Allow: "POST, OPTIONS", ...corsHeaders },
  });
}

/**
 * Handles MCP Streamable HTTP requests without sessions: serverless instances share no memory,
 * so every request gets its own server and is answered in the same response.
 */
export async function POST(event: { request: Request }) {
  if (!MCP_PATHS.has(getPathname(event.request))) {
    return new Response("Not Found", { status: 404, headers: corsHeaders });
  }

  const server = createNikalaMcpServer();
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  try {
    await server.connect(transport);
    const response = await transport.handleRequest(event.request);
    const headers = new Headers(response.headers);
    for (const [name, value] of Object.entries(corsHeaders)) headers.set(name, value);

    return new Response((await response.text()) || null, { status: response.status, headers });
  } finally {
    await server.close();
  }
}

export async function GET(event: { request: Request }) {
  const acceptsStream = event.request.headers.get("accept")?.includes("text/event-stream");
  if (acceptsStream || getPathname(event.request) === "/api/mcp/sse") return methodNotAllowed();

  return new Response(
    "Nikala UI Model Context Protocol (MCP) Server\n\nEndpoint (Streamable HTTP): POST /api/mcp\n",
    { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8", ...corsHeaders } }
  );
}

export async function DELETE() {
  return methodNotAllowed();
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders });
}
