import crypto from "crypto";
import { Router, Request, Response } from "express";
import {
  getObservabilitySnapshot,
  renderPrometheusMetrics,
} from "../services/observability_service";

export const observabilityRouter = Router();

function safeTokenEquals(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function requireMetricsAuth(req: Request, res: Response): boolean {
  const token = (process.env.METRICS_TOKEN || "").trim();
  if (!token) {
    if (process.env.NODE_ENV === "production") {
      res.status(503).json({
        error: "Metrics endpoint is disabled until METRICS_TOKEN is configured.",
      });
      return false;
    }
    return true;
  }
  const auth = String(req.headers.authorization || "");
  const headerToken = String(req.headers["x-metrics-token"] || "");
  const bearer = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (
    (bearer && safeTokenEquals(bearer, token)) ||
    (headerToken && safeTokenEquals(headerToken, token))
  ) {
    return true;
  }
  res.status(401).json({ error: "Metrics token required." });
  return false;
}

/**
 * GET /api/metrics
 * Prometheus text exposition. Fails closed in production if METRICS_TOKEN is unset.
 */
observabilityRouter.get("/", (req: Request, res: Response) => {
  if (!requireMetricsAuth(req, res)) return;
  res.setHeader("Content-Type", "text/plain; version=0.0.4; charset=utf-8");
  res.status(200).send(renderPrometheusMetrics());
});

observabilityRouter.get("/summary", (req: Request, res: Response) => {
  if (!requireMetricsAuth(req, res)) return;
  res.json({ success: true, ...getObservabilitySnapshot() });
});
