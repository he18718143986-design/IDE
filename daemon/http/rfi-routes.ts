import type * as http from "node:http";
import type { StagentDaemon } from "../server";
import {
  answerRfiInputSchema,
  rejectRfiInputSchema,
} from "../../src/lib/rfi.schema";

function pathParts(pathname: string): string[] {
  return pathname.split("/").filter(Boolean).map(decodeURIComponent);
}

export async function handleRfiRoutes(
  server: StagentDaemon,
  req: http.IncomingMessage,
  res: http.ServerResponse,
  method: string,
  pathname: string,
): Promise<void> {
  const store = server.orchestrator.getRfiStore();
  const url = new URL(req.url ?? "/", "http://127.0.0.1");

  if (method === "GET" && pathname === "/api/rfis") {
    const contractId = url.searchParams.get("contract_id") ?? "";
    if (!contractId) {
      server.sendJson(res, 400, {
        code: "E_RFI_CONTRACT_REQUIRED",
        error: "contract_id is required",
      });
      return;
    }
    if (!server.orchestrator.getStore().get(contractId)) {
      server.sendJson(res, 404, {
        code: "E_CONTRACT_NOT_FOUND",
        error: "Contract not found",
      });
      return;
    }
    try {
      server.sendJson(res, 200, { rfis: store.list(contractId) });
    } catch (error) {
      server.sendJson(res, 400, {
        code: "E_RFI_INVALID_PATH",
        error: error instanceof Error ? error.message : String(error),
      });
    }
    return;
  }

  const parts = pathParts(pathname);
  if (parts.length !== 5 || parts[0] !== "api" || parts[1] !== "rfis") {
    server.sendJson(res, 404, { error: "Not Found", path: pathname });
    return;
  }
  const [, , contractId, rfiId, action] = parts;
  if (
    !contractId ||
    !rfiId ||
    !action ||
    !server.orchestrator.getStore().get(contractId)
  ) {
    server.sendJson(res, 404, {
      code: "E_CONTRACT_NOT_FOUND",
      error: "Contract not found",
    });
    return;
  }

  try {
    if (method !== "POST") {
      server.sendJson(res, 405, { error: "Method not allowed" });
      return;
    }
    if (action === "answer") {
      const input = answerRfiInputSchema.parse(await server.readJsonBody(req));
      const record = await store.answer(contractId, rfiId, input);
      server.sendJson(res, 200, { rfi: record });
      return;
    }
    if (action === "reject") {
      const input = rejectRfiInputSchema.parse(await server.readJsonBody(req));
      const record = await store.reject(contractId, rfiId, input.reason);
      server.sendJson(res, 200, { rfi: record });
      return;
    }
    if (action === "close") {
      const record = await store.close(contractId, rfiId);
      server.sendJson(res, 200, { rfi: record });
      return;
    }
    server.sendJson(res, 404, { error: "Unknown RFI action" });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const code = (error as { code?: string })?.code;
    server.sendJson(res, code === "E_RFI_TRANSITION" ? 409 : 400, {
      code: code ?? "E_RFI_REQUEST_INVALID",
      error: message,
    });
  }
}
