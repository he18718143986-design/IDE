import type http from "node:http";
import type { StagentDaemon } from "../server";
import { answerRfi, closeRfi, listRfis, readRfi, rejectRfi, RfiStoreError } from "../rfi/rfi-store";
import { RfiTransitionError } from "../../src/lib/rfi.schema";

/** Mounted by the existing authenticated Daemon HTTP server; this module opens no listener. */
export async function handleRfiRoutes(
  server: StagentDaemon,
  req: http.IncomingMessage,
  res: http.ServerResponse,
  method: string,
  pathname: string,
): Promise<void> {
  try {
    if (method === "GET" && pathname === "/api/rfis") {
      const url = new URL(req.url ?? "/api/rfis", "http://127.0.0.1");
      const contractId = url.searchParams.get("contract_id");
      if (!contractId) {
        server.sendJson(res, 400, { code: "E_RFI_INVALID_PATH", message: "contract_id is required" });
        return;
      }
      server.sendJson(res, 200, { rfis: listRfis(server.repoRoot, contractId) });
      return;
    }

    const actionMatch = pathname.match(/^\/api\/rfis\/([^/]+)\/([^/]+)\/(answer|reject|close)$/);
    if (actionMatch) {
      const contractId = decodeURIComponent(actionMatch[1]!);
      const rfiId = decodeURIComponent(actionMatch[2]!);
      const action = actionMatch[3]!;
      if (method !== "POST") {
        server.sendJson(res, 405, { code: "METHOD_NOT_ALLOWED", message: "Method not allowed" });
        return;
      }
      if (action === "answer") {
        const body = await server.readJsonBody(req) as { answer?: unknown; resolution?: unknown };
        if (typeof body?.answer !== "string" || !body.answer.trim() ||
            (body.resolution !== "CLARIFICATION" && body.resolution !== "SCOPE_CHANGE")) {
          server.sendJson(res, 400, { code: "E_RFI_INVALID", message: "answer and a valid resolution are required" });
          return;
        }
        const rfi = answerRfi(server.repoRoot, contractId, rfiId, {
          answer: body.answer,
          resolution: body.resolution,
        });
        server.sendJson(res, 200, {
          rfi,
          requires_scheme_patch: rfi.resolution === "SCOPE_CHANGE",
          authorization_changed: false,
        });
        return;
      }
      if (action === "reject") {
        const body = await server.readJsonBody(req) as { reason?: unknown };
        if (body?.reason !== undefined && typeof body.reason !== "string") {
          server.sendJson(res, 400, { code: "E_RFI_INVALID", message: "reason must be a string" });
          return;
        }
        server.sendJson(res, 200, { rfi: rejectRfi(server.repoRoot, contractId, rfiId, body?.reason as string | undefined) });
        return;
      }
      server.sendJson(res, 200, { rfi: closeRfi(server.repoRoot, contractId, rfiId) });
      return;
    }

    const detailMatch = pathname.match(/^\/api\/rfis\/([^/]+)\/([^/]+)$/);
    if (detailMatch && method === "GET") {
      const contractId = decodeURIComponent(detailMatch[1]!);
      const rfiId = decodeURIComponent(detailMatch[2]!);
      const rfi = readRfi(server.repoRoot, contractId, rfiId);
      if (!rfi) {
        server.sendJson(res, 404, { code: "E_RFI_NOT_FOUND", message: "RFI not found" });
        return;
      }
      server.sendJson(res, 200, { rfi });
      return;
    }
    server.sendJson(res, 404, { code: "NOT_FOUND", message: "RFI route not found" });
  } catch (error) {
    if (error instanceof RfiStoreError) {
      const status = error.code === "E_RFI_NOT_FOUND" ? 404 : error.code === "E_RFI_ALREADY_EXISTS" ? 409 : 400;
      server.sendJson(res, status, { code: error.code, message: error.message });
      return;
    }
    if (error instanceof RfiTransitionError) {
      server.sendJson(res, 409, { code: error.code, message: error.message });
      return;
    }
    server.sendJson(res, 400, { code: "E_RFI_INVALID", message: (error as Error).message });
  }
}
