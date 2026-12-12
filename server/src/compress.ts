// GZIP FOR THE JSON ROADS (smooth-running Build 3, Nigel
// 2026-12-11): the territory snapshot was served uncompressed
// in the app — 533 KB of tiles alone on the audit fixture,
// 3.82 MB with every column shaped, at a 2.8 s idle / 0.5 s
// battle cadence. No compression middleware stood in
// server/src/index.ts, and whether a proxy gzipped was
// unverified, so the app now gzips its own JSON answers.
//
// Only res.json is intercepted: every API road (homeland,
// Table config/sign-in, rooms) answers through it, while
// static files, blobs, legal pages and the Stripe webhook's
// raw-body road keep their exact present serving. Small
// answers ride plain (the gzip header would cost more than
// it saves), a client that does not offer gzip gets plain
// JSON exactly as before, and any gzip failure falls back
// to the plain answer — compression can never break a read.
import type { NextFunction, Request, Response } from "express";
import { gzip } from "node:zlib";

/** Below this, plain JSON is the smaller wire. */
const GZIP_MIN_BYTES = 1024;

function acceptsGzip(req: Request): boolean {
  const header = req.headers["accept-encoding"];
  if (!header) return false;
  for (const part of String(header).split(",")) {
    const [token, ...params] = part.trim().split(";");
    if (token.trim().toLowerCase() !== "gzip" && token.trim() !== "*") continue;
    // An explicit q=0 refuses the encoding, whatever else is offered.
    const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
    if (q && Number(q.slice(2)) === 0) return false;
    return true;
  }
  return false;
}

export function gzipJson(req: Request, res: Response, next: NextFunction): void {
  if (req.method === "HEAD" || !acceptsGzip(req)) { next(); return; }
  const plainJson = res.json.bind(res);
  res.json = ((body: unknown) => {
    if (res.headersSent || res.getHeader("Content-Encoding")) return plainJson(body);
    let text: string;
    try {
      text = JSON.stringify(body) ?? "null";
    } catch {
      return plainJson(body);
    }
    if (Buffer.byteLength(text) < GZIP_MIN_BYTES) return plainJson(body);
    gzip(text, { level: 6 }, (err, buf) => {
      if (err || res.headersSent || res.writableEnded) {
        if (!res.headersSent && !res.writableEnded) plainJson(body);
        return;
      }
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Content-Encoding", "gzip");
      res.setHeader("Vary", "Accept-Encoding");
      res.setHeader("Content-Length", String(buf.length));
      res.removeHeader("ETag");
      res.end(buf);
    });
    return res;
  }) as Response["json"];
  next();
}
