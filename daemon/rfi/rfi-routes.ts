import type http from "node:http";
import { z } from "zod";
import {
  RfiContractIdSchema,
  RfiIllegalTransitionError,
  RfiNotFoundError,
} from "../../src/lib/rfi.schema";
import { answerRfi, closeRfi, listRfis, rejectRfi } from "./rfi-store";

export interface RfiRouteServer {
  readonly repoRoot: string;
  readJsonBody(req: http.IncomingMessage): Promise<unknown>;
  sendJson(
    res: http.ServerResponse,
    statusCode: number,
    payload: unknown,
  ): void;
}

function routeContractId(value: unknown): string {
  return RfiContractIdSchema.parse(value);
}

function recordBody(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new z.ZodError([
      {
        code: z.ZodIssueCode.custom,
        path: [],
        message: "JSON object required",
      },
    ]);
  }
  return value as Record<string, unknown>;
}

export async function handleRfiRoutes(
  server: RfiRouteServer,
  req: http.IncomingMessage,
  res: http.ServerResponse,
  method: string,
  pathname: string,
): Promise<void> {
  try {
    if (method === "GET" && pathname === "/api/rfis") {
      const url = new URL(req.url ?? "/api/rfis", "http://127.0.0.1");
      const contractId = routeContractId(url.searchParams.get("contract_id"));
      server.sendJson(res, 200, {
        rfis: listRfis(server.repoRoot, contractId),
      });
      return;
    }

    const match = pathname.match(
      /^\/api\/rfis\/([0-9a-f-]{36})\/(answer|reject|close)$/i,
    );
    if (!match) {
      server.sendJson(res, 404, { error: "Not Found", path: pathname });
      return;
    }
    if (method !== "POST") {
      server.sendJson(res, 405, { error: "Method not allowed" });
      return;
    }

    const rfiId = match[1]!;
    const action = match[2]!;
    const body = recordBody(await server.readJsonBody(req));
    const contractId = routeContractId(body["contract_id"]);

    if (action === "answer") {
      const rfi = answerRfi(server.repoRoot, contractId, rfiId, {
        answer: body["answer"],
        resolution: body["resolution"],
      });
      server.sendJson(res, 200, {
        rfi,
        requires_scheme_patch: rfi.resolution === "SCOPE_CHANGE",
      });
      return;
    }

    if (action === "reject") {
      const rfi = rejectRfi(server.repoRoot, contractId, rfiId, {
        reason: body["reason"],
      });
      server.sendJson(res, 200, { rfi });
      return;
    }

    const rfi = closeRfi(server.repoRoot, contractId, rfiId);
    server.sendJson(res, 200, { rfi });
  } catch (err) {
    if (err instanceof RfiIllegalTransitionError) {
      server.sendJson(res, 409, {
        error: err.message,
        code: "E_RFI_ILLEGAL_TRANSITION",
      });
      return;
    }
    if (err instanceof RfiNotFoundError) {
      server.sendJson(res, 404, {
        error: err.message,
        code: "E_RFI_NOT_FOUND",
      });
      return;
    }
    if (err instanceof z.ZodError) {
      server.sendJson(res, 400, {
        error: "Invalid RFI request",
        issues: err.issues,
      });
      return;
    }
    server.sendJson(res, 500, {
      error: "RFI operation failed",
      code: "E_RFI_STORE_FAILURE",
    });
  }
}
