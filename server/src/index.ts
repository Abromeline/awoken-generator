import express from "express";
import { join, resolve } from "node:path";
import { existsSync } from "node:fs";
import { blobs, DATA_DIR, journalMode, synchronousMode, withWriteContext, writeRateSnapshot } from "./store.js";
import { handlers, landKeyFor, noteLandChanged, reconcileXpRecurve, reconcileStatEvery3, soilWriteStats, type ActionContext, type ActionName } from "./actions.js";
import { ORDER_ID_RE, orderBodyHash, orderReceiptStats, orderStatus, runOrderOnce } from "./orderReceipts.js";
import { convertInventedStacks } from "./drops.js";
import { stripeConfig, createCheckoutSession, createBetaCheckoutSession, createDonationCheckoutSession, createPortalSession, stripeWebhookHandler } from "./stripe.js";
import { donationAccessGranted } from "./donate.js";
import { betaFreeState, betaOwned, claimBetaFreeSeat, redeemBetaCode, setBetaFreeAccess, tenderFromPlayCookie, PLAY_COOKIE } from "./beta.js";
import { listMpTenders, reportMpMatch, startMpMatch, startUnrankedMpMatch } from "./mp.js";
import { BETA_PRICE_CENTS, BETA_PLAY_DIR, formatUsd } from "./config.js";
import {
  claimFreeWake, claimWelcome, getWelcomeStatus, reconstituteWelcome, seedWelcome, visitorIdFromHeader, welcomeIdentity,
} from "./welcome.js";
import { tenderFromToken, tenderOwnerKey, tenderTokenFromHeader } from "./tenders.js";
import { getFrontLessonsSeen, markFrontLessonSeen } from "./frontLessons.js";
import { isEntranceAccount } from "./entrance.js";
import { groveStatus, recordPlanting } from "./grove.js";
import { lockWorkshop, requireWorkshop, unlockWorkshop, workshopLockEnabled, workshopTokenValid, workshopTokenFromRequest, WORKSHOP_COOKIE } from "./workshopAuth.js";
import { registerTableRoutes, registerTableSocket, tableDoorMode } from "./table.js";
import { registerRoomRoutes, resolveRoomSeat } from "./rooms.js";
import { startMasterClock } from "./masterClock.js";
import { registerExportDoor } from "./exportDoor.js";
import { gzipJson } from "./compress.js";
import { registerMovementSocket, registerMovementStream, socketOrderStats } from "./movementStream.js";
import { SINGLE_OWNER } from "./credits.js";

const app = express();
app.disable("x-powered-by");

// Stripe webhook FIRST: the signature can only be verified against the raw body.
app.post("/api/stripe/webhook", express.raw({ type: "application/json" }), (req, res) => {
  void stripeWebhookHandler(
    { body: req.body as Buffer, headers: req.headers as Record<string, string | string[] | undefined> },
    { status: (code: number) => ({ json: (body: unknown) => { res.status(code).json(body); } }) }
  );
});

// GZIP FOR THE JSON ROADS (smooth-running Build 3): every
// API answer past a kilobyte rides gzipped when the client
// offers it — the territory snapshot above all. Mounted
// after the Stripe webhook, whose road stays untouched.
app.use(gzipJson);

// Base64 PNG payloads (composites, uploads) can be large.
app.use(express.json({ limit: "25mb" }));

// getTerritoryOnce is the snapshot settle's own body, walked
// only through getTerritory's shared-settle door — no road of
// its own.
const actionNames = (Object.keys(handlers) as ActionName[]).filter((n) => n !== "getTerritoryOnce");
// Everything the workshop touches but the Tender ritual doesn't: gated by
// the workshop token when WORKSHOP_PASSWORD is set.
const WORKSHOP_ACTIONS = new Set([
  "uploadGrimoireGlyph",
  "setGlyphSort",
  "setGlyphSpell",
  "deleteGrimoireGlyph",
  "upsertGrimoireSpell",
  "deleteGrimoireSpell",
  "uploadCardBorder",
  "setCardBorderSelection",
  "setCardBorderFit",
  "deleteCardBorder",
  "uploadLayerAsset",
  "uploadTerrainArt",
  "deleteTerrainArt",
  "updateLayerAssetStats",
  "updateLayerAssetElement",
  "renameLayerAsset",
  "deleteLayerAsset",
  "moveLayerAsset",
  "deleteAwoken",
  "getWorkshopStudio",
  "getZodiacGraph",
  "saveZodiacNode",
  "deleteZodiacNode",
  "addZodiacEdge",
  "deleteZodiacEdge",
  "resetZodiacGraph",
  "listTenders",
  "adminSendTenderMessage",
  "adminRefillAllEnergy",
  "adminResetWorldTiles",
  "adminSetEnergy",
  "adminSetWave",
  "adminGetTenderDeck",
  "adminClearTimers",
  "adminGiftWake",
  "adminMintWakeCodes",
  "adminListWakeCodes",
  "adminRevokeWakeCode",
  "adminGrantAspectPoints",
  "setUiConfig",
  "updateUITheme",
  "uploadUiSprite",
  "setEnemySpriteSelection",
  "addCompendiumEntry",
  "updateCompendiumEntry",
  "deleteCompendiumEntry",
  "importCompendium",
  "setSiteColor",
  "adminResetTenderPassword",
  "grantReclassToken",
  "saveGlyph",
  "deleteGlyph",
  "updateLayerAssetRarity",
  "addBattleTrack",
  "toggleBattleTrack",
  "deleteBattleTrack",
  "updateTrackPages",
  "assignRandomAspects",
  "adminResetTenderPassword",
  "listFeedback",
  "pinFeedback",
  "replyFeedback",
  "deleteFeedback",
  // BLUEPRINTS (Nigel, 2026-12-20): the node editor is the
  // workshop's alone.
  "getBlueprintShelf", "saveBlueprintGraph", "restoreBlueprintGraph",
  "deleteBlueprintGraph", "attachBlueprintGraph",
]);
// THE ROOM LAYER's guard (THE HOMELAND SERVES DISCORD,
// 2026-10-28): acts that belong to a Tender alone on their own
// land — roads the room never walks. The solo-only first-seed
// bookkeeping, the Tender-figure walk (a seat walks by standing
// in the room: /api/room/stand), the manually-fired battle
// resolves, and the key-parameterised settle internals, which a
// direct call would aim at a stranger's key entirely. Refused
// in plain words; the room's own acts are the land's own.
const ROOM_REFUSED_ACTIONS = new Set<string>([
  "setTenderTile",
  "claimFirstSeedReward", "endFirstSeedRun", "commitToConfluence",
  "setChampion", "addFieldToParty", "resolveBattle",
  "feedEnergy", "hoverSpend",
  "settleMarches", "settleIncursions", "settleSeedCalm", "settleSeedMissions",
  // THE DOOR (ENTRANCE BUILD 1, 2026-11-01): the entrance is
  // walked alone, on the homeland face — never through a room
  // seat, where the door's writes would land on the room's land.
  "entranceChooseClass", "entranceChooseSpell", "entranceWakeThree",
  // THE AWARD ROAD (ENTRANCE BUILD 2, 2026-11-02): the road's
  // one writing action — a door opened — is the homeland's
  // too; a room seat's surfaces are the Table's, not the road's.
  "entranceNavOpened",
]);
function cookieValue(header: unknown, name: string): string | null {
  if (typeof header !== "string") return null;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq > 0 && part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim() || null;
  }
  return null;
}
function rememberCookie(name: string, token: string, req: { headers: Record<string, string | string[] | undefined> }): string {
  const secure = String(req.headers["x-forwarded-proto"] ?? "").includes("https");
  return `${name}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${365 * 24 * 3600}${secure ? "; Secure" : ""}`;
}
function forgetCookie(name: string, req: { headers: Record<string, string | string[] | undefined> }): string {
  const secure = String(req.headers["x-forwarded-proto"] ?? "").includes("https");
  return `${name}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`;
}
type DispatchHeaders = Record<string, string | string[] | undefined>;
interface DispatchOutcome {
  status: number; body: unknown; replay: boolean;
  rememberToken?: string; forgetToken?: boolean;
}
/** THE ONE DISPATCHER: every action — HTTP door or socket
 *  order channel — walks this same road: workshop gate,
 *  Tender/room-seat resolution, watcher and room refusals,
 *  order receipts. The socket (movementStream.ts) gains no
 *  second authority; it is a faster road to this door, and
 *  the HTTP door stands whole as fallback. */
async function dispatchAction(
  name: ActionName, body: unknown, headers: DispatchHeaders, orderId: string | null,
): Promise<DispatchOutcome> {
  const req = { headers };
  if (WORKSHOP_ACTIONS.has(name)) requireWorkshop(req);
  const tenderToken = tenderTokenFromHeader(headers["x-tender-token"])
    ?? tenderTokenFromHeader(cookieValue(headers.cookie, "awoken_tender"));
  const tender = await tenderFromToken(tenderToken);
  // THE ROOM LAYER's seam: a seat token stands this call
  // inside a room — the handler then reads THE ROOM'S LAND
  // for every land fact and the CALLER's own account for
  // every purse (actions.ts: landKeyFor / actorKeyFor). A
  // seat binds only to its own Tender, or to a watcher, who
  // may read the land and nothing else; a seat token naming
  // another Tender is no seat at all.
  const seat = resolveRoomSeat(typeof headers["x-room-seat"] === "string" ? headers["x-room-seat"] : null);
  let room: ActionContext["room"] = null;
  if (seat) {
    if (seat.watcher) room = { code: seat.code, landOwnerKey: seat.landOwnerKey, watcher: true, seatTileId: seat.seatTileId };
    else if (tender && seat.tenderId === tender.id) room = { code: seat.code, landOwnerKey: seat.landOwnerKey, watcher: false, seatTileId: seat.seatTileId };
  }
  if (room) {
    if (room.watcher && name !== "getTerritory") {
      throw Object.assign(new Error("Watchers may look, and no more — take a seat at the Table to act on the land."), { status: 403 });
    }
    if (ROOM_REFUSED_ACTIONS.has(name)) {
      throw Object.assign(new Error("That road belongs to a Tender alone on their own land — in a room it is not walked. (The room runs the homeland as it stands; the acts a room shares are the land's own.)"), { status: 400 });
    }
  }
  const handler = (handlers[name] as (args: unknown, ctx?: ActionContext) => Promise<unknown>).bind(handlers);
  const ctx: ActionContext = {
    visitorId: visitorIdFromHeader(headers["x-visitor-id"]),
    tender,
    tenderToken,
    // Resolved here (not in WORKSHOP_ACTIONS) so mixed public/workshop
    // handlers like saveAwoken can gate their own workshop branch.
    workshopAuthorized: workshopTokenValid(workshopTokenFromRequest(req)),
    room,
  };
  // Push 148: writes land under the action's own name
  // in the write-rate log (action:getTerritory, …);
  // clock steps and passive stretches refine it inside.
  const run = () => withWriteContext(`action:${name}`, () => handler(body ?? {}, ctx));
  // ORDER RECEIPTS (Nigel, 2026-12-19): an order given
  // with a client-minted mark runs once under that
  // mark; a retry is answered from the receipt, never
  // re-run, so a slow land can no longer leave the
  // giver guessing whether it landed (orderReceipts.ts).
  // Reads carry no mark and walk the plain road. The
  // socket road carries the same mark, so a giving that
  // crosses roads mid-flight still lands once only.
  let result: unknown;
  let replay = false;
  if (orderId) {
    const actor = tender ? `tender:${tender.id}` : (ctx.visitorId ?? "anon");
    const outcome = await runOrderOnce(
      `${actor}:${room ? `room:${room.code}:` : ""}${orderId}`,
      name, orderBodyHash(name, body ?? {}), run);
    replay = outcome.replay;
    if (outcome.status >= 400) return { status: outcome.status, body: outcome.body, replay };
    result = outcome.body;
    // A landed order ends any snapshot settle that
    // began before it: the next read settles afresh
    // rather than joining the pre-order snapshot.
    if (!outcome.replay) noteLandChanged(landKeyFor(ctx));
  } else {
    result = await run();
  }
  return {
    status: 200, body: result, replay,
    rememberToken: (name === "loginTender" || name === "claimTender") && result && typeof result === "object" && "token" in result
      ? String((result as { token: unknown }).token) : undefined,
    forgetToken: name === "logoutTender",
  };
}

for (const name of actionNames) {
  app.post(`/api/${name}`, async (req, res) => {
    try {
      const orderId = typeof req.headers["x-order-id"] === "string" && ORDER_ID_RE.test(req.headers["x-order-id"])
        ? req.headers["x-order-id"] : null;
      const outcome = await dispatchAction(name, req.body ?? {}, req.headers, orderId);
      if (outcome.replay) res.setHeader("X-Order-Replay", "1");
      if (outcome.rememberToken) res.setHeader("Set-Cookie", rememberCookie("awoken_tender", outcome.rememberToken, req));
      if (outcome.forgetToken) res.setHeader("Set-Cookie", forgetCookie("awoken_tender", req));
      res.status(outcome.status).json(outcome.body);
    } catch (error) {
      sendError(res, error);
    }
  });
}

function sendError(res: express.Response, error: unknown) {
  const status = typeof (error as { status?: unknown }).status === "number"
    ? (error as { status: number }).status
    : 500;
  const message = error instanceof Error ? error.message : "Something interrupted the ritual.";
  res.status(status).json({ error: message });
}

/** The welcome ritual needs a Tender account (or a grandfathered soft visitor). */
async function needWelcomeIdentity(req: express.Request) {
  return welcomeIdentity(
    tenderTokenFromHeader(req.headers["x-tender-token"]),
    visitorIdFromHeader(req.headers["x-visitor-id"])
  );
}

// Welcome ritual: first-visit greeting, held-apart Awoken, 4-hourly free wakes.
// Gated to Tender accounts (soft visitors grandfathered only if welcomed).
app.get("/api/welcome", async (req, res) => {
  try { res.json(await getWelcomeStatus((await needWelcomeIdentity(req)).ownerKey)); }
  catch (error) { sendError(res, error); }
});
app.post("/api/welcome/seed", async (req, res) => {
  try { const id = await needWelcomeIdentity(req); res.json(await seedWelcome(id.ownerKey, id.ownerName, req.body ?? {})); }
  catch (error) { sendError(res, error); }
});
app.post("/api/welcome/claim", async (req, res) => {
  try { res.json(await claimWelcome((await needWelcomeIdentity(req)).ownerKey, req.body ?? {})); }
  catch (error) { sendError(res, error); }
});
app.post("/api/welcome/reconstitute", async (req, res) => {
  try { const id = await needWelcomeIdentity(req); res.json(await reconstituteWelcome(id.ownerKey, id.ownerName, req.body ?? {})); }
  catch (error) { sendError(res, error); }
});
app.post("/api/welcome/free-wake", async (req, res) => {
  try { const id = await needWelcomeIdentity(req); res.json(await claimFreeWake(id.ownerKey, id.ownerName, req.body ?? {})); }
  catch (error) { sendError(res, error); }
});

// The whisper's front-screen lessons (Nigel, 2026-10-23 23:23;
// shape law 23:37): the first-touch registry. Unlike the welcome
// ritual, this door serves the UNCLAIMED too — the claim lesson
// fires for them — so identity is the front screen's own: a
// Tender token keys "tender:<id>" (the standing owner key); the
// browser visitor id the client already sends keys a visitor.
// Both keys ride every read (union), so a lesson served before
// the claim stays served after it; a mark lands on the primary
// key — the Tender's when claimed, the visitor's before.
async function frontLessonKeys(req: express.Request): Promise<string[]> {
  const keys: string[] = [];
  const tender = await tenderFromToken(tenderTokenFromHeader(req.headers["x-tender-token"]));
  if (tender) keys.push(tenderOwnerKey(tender.id));
  const visitorId = visitorIdFromHeader(req.headers["x-visitor-id"]);
  if (visitorId && !keys.includes(visitorId)) keys.push(visitorId);
  if (!keys.length) {
    throw Object.assign(new Error("No visitor mark and no Tender — the whisper has no one to remember."), { status: 403 });
  }
  return keys;
}
// THE OLD ORDER, SUPERSEDED AT THE DOOR (ENTRANCE BUILD 2,
// 2026-11-02): for entrance accounts, the lessons that teach
// the OLD entrance order never fire — the choosing-after-three
// ("choose"), the twenty-before-the-field ("twenty" on the
// front screen and its homeland twin "seed": "Twenty held —
// the starseed can be claimed…"), and the early-entry warnings
// ("early" on the front screen, "warning" on the homeland).
// The entrance player's choosing stands BEFORE the waking,
// their twenty are the award road itself, and their first
// entry to the cursed lands is the designed lesson at the
// game's own pace — the warnings' premise is not theirs.
// Supersede is served, not stored: an entrance Tender's seen
// set reads with these keys already inside it (so neither
// whisper ever picks them), and a mark for one of them is
// answered without writing. Every other lesson — the claim,
// the waking, the map's own teachings, the growth cycle —
// stands for entrance accounts exactly as for everyone.
const ENTRANCE_SUPERSEDED_LESSONS = ["choose", "twenty", "early", "warning", "seed"];
async function frontLessonsSeenFor(req: express.Request): Promise<{ seen: string[] }> {
  const keys = await frontLessonKeys(req);
  const seen = (await getFrontLessonsSeen(keys)).seen;
  const tenderKey = keys.find((k) => k.startsWith("tender:"));
  if (tenderKey && isEntranceAccount(tenderKey)) {
    return { seen: [...new Set([...seen, ...ENTRANCE_SUPERSEDED_LESSONS])] };
  }
  return { seen };
}
app.get("/api/front-lessons", async (req, res) => {
  try { res.json(await frontLessonsSeenFor(req)); }
  catch (error) { sendError(res, error); }
});
app.post("/api/front-lessons/seen", async (req, res) => {
  try {
    const keys = await frontLessonKeys(req);
    const tenderKey = keys.find((k) => k.startsWith("tender:"));
    const lessonKey = (req.body as { lessonKey?: unknown } | null)?.lessonKey;
    if (tenderKey && typeof lessonKey === "string"
      && ENTRANCE_SUPERSEDED_LESSONS.includes(lessonKey) && isEntranceAccount(tenderKey)) {
      res.json(await frontLessonsSeenFor(req));
      return;
    }
    await markFrontLessonSeen(keys, req.body ?? {});
    res.json(await frontLessonsSeenFor(req));
  }
  catch (error) { sendError(res, error); }
});

// The Grove Fund: public tally, workshop-recorded plantings.
app.get("/api/grove", async (_req, res) => {
  try { res.json(await groveStatus()); }
  catch (error) { sendError(res, error); }
});
app.post("/api/grove/record-planting", async (req, res) => {
  try { requireWorkshop(req); res.json(await recordPlanting(req.body ?? {})); }
  catch (error) { sendError(res, error); }
});

// Workshop lock: public status, password-for-token unlock.
app.get("/api/workshop/status", (req, res) => res.json({ locked: workshopLockEnabled(), remembered: workshopTokenValid(workshopTokenFromRequest(req)) }));
app.post("/api/workshop/unlock", async (req, res) => {
  try {
    const password = (req.body as { password?: unknown } | null)?.password;
    const unlocked = unlockWorkshop(password);
    res.setHeader("Set-Cookie", rememberCookie(WORKSHOP_COOKIE, unlocked.token, req));
    res.json(unlocked);
  } catch (error) { sendError(res, error); }
});
// Locking the workshop: the device presents its own token and the
// server forgets it — possession of the token is authority enough
// to give it up. Answers ok whether or not the token was live.
app.post("/api/workshop/lock", (req, res) => {
  lockWorkshop(workshopTokenFromRequest(req));
  res.setHeader("Set-Cookie", forgetCookie(WORKSHOP_COOKIE, req));
  res.json({ ok: true });
});

// Blob serving: /blobs/<base64url(logical key)> -> stored bytes.
app.get("/blobs/:b64", (req, res) => {
  try {
    const key = Buffer.from(req.params.b64, "base64url").toString("utf8");
    const found = blobs.get(key);
    if (!found) { res.status(404).json({ error: "Not found." }); return; }
    res.setHeader("Content-Type", found.contentType);
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.send(found.bytes);
  } catch {
    res.status(400).json({ error: "Bad blob reference." });
  }
});

// Stripe: public config, checkout, and customer portal. Keys come from env;
// without them these endpoints explain what is missing (never a crash).
app.get("/api/stripe/config", (_req, res) => res.json(stripeConfig()));
app.post("/api/stripe/checkout", async (req, res) => {
  try {
    const tender = await tenderFromToken(tenderTokenFromHeader(req.headers["x-tender-token"]));
    if (!tender) throw Object.assign(new Error("Claim your secret code to gather wakes."), { status: 403 });
    const result = await createCheckoutSession({
      headers: req.headers as Record<string, string | string[] | undefined>,
      visitorId: tenderOwnerKey(tender.id),
    });
    res.json(result);
  } catch (error) {
    const status = typeof (error as { status?: number }).status === "number" ? (error as { status: number }).status : 500;
    res.status(status).json({ error: error instanceof Error ? error.message : "Checkout could not begin." });
  }
});
app.post("/api/stripe/portal", async (req, res) => {
  try {
    // Same gate as checkout: the portal opens the customer's billing
    // surface, so it requires a Tender session — never an open door.
    const tender = await tenderFromToken(tenderTokenFromHeader(req.headers["x-tender-token"]));
    if (!tender) throw Object.assign(new Error("Claim your secret code to manage your wakes."), { status: 403 });
    const result = await createPortalSession({ headers: req.headers as Record<string, string | string[] | undefined> });
    res.json(result);
  } catch (error) {
    const status = typeof (error as { status?: number }).status === "number" ? (error as { status: number }).status : 500;
    res.status(status).json({ error: error instanceof Error ? error.message : "The portal could not be opened." });
  }
});

// THE AWOKIN BETA (Nigel, ruled 2026-11-25): the buy-in door on the
// Tender's home screen. Status and checkout hang on the Tender's own
// session; buying in is recorded by the Stripe webhook (stripe.ts),
// and /api/beta/enter trades the session for the play cookie.
app.get("/api/beta/status", async (req, res) => {
  const tender = await tenderFromToken(tenderTokenFromHeader(req.headers["x-tender-token"]));
  if (!tender) { res.status(403).json({ error: "Become a Tender first — the beta is Tenders' to buy into." }); return; }
  const free = betaFreeState();
  res.json({
    owned: await betaOwned(tender.id),
    priceCents: BETA_PRICE_CENTS,
    priceLabel: formatUsd(BETA_PRICE_CENTS),
    // FREE ACCESS (Nigel, 2026-12-02): while an opening stands,
    // the panel offers a free seat instead of the checkout.
    freeAccess: { open: free.on && free.seatsLeft > 0, seatsLeft: free.seatsLeft, seatsTotal: free.seatsTotal },
  });
});
// FREE ACCESS (Nigel, 2026-12-02): the workshop button reads and
// flips the event. Gated by requireWorkshop — the same authority
// as every workshop-only action (the workshop token, when the
// workshop lock is set). Reading the state is the workshop's too:
// the Tender face learns only what /api/beta/status tells it.
app.get("/api/beta/free-access", (req, res) => {
  try {
    requireWorkshop(req);
    res.json(betaFreeState());
  } catch (error) {
    sendError(res, error);
  }
});
app.post("/api/beta/free-access", (req, res) => {
  try {
    requireWorkshop(req);
    const on = (req.body as { on?: unknown } | undefined)?.on;
    if (typeof on !== "boolean") throw Object.assign(new Error("Say true or false — the toggle takes one word."), { status: 400 });
    res.json(setBetaFreeAccess(on));
  } catch (error) {
    sendError(res, error);
  }
});
// The free claim: a signed-in Tender who does not already own
// the beta takes one seat. An owner is refused BEFORE the seat
// is touched — their seat stays for someone else, the same law
// the redeem codes keep.
app.post("/api/beta/free-claim", async (req, res) => {
  const tender = await tenderFromToken(tenderTokenFromHeader(req.headers["x-tender-token"]));
  if (!tender) { res.status(403).json({ error: "Become a Tender first — the beta is Tenders' to join." }); return; }
  if (await betaOwned(tender.id)) { res.status(409).json({ error: "You have already bought in — your link plays the game now, and this seat stays for another Tender." }); return; }
  const claim = claimBetaFreeSeat(tender.id);
  if (!claim) { res.status(400).json({ error: "The free seats are gone — the payment wall is back up." }); return; }
  res.json({ owned: true, seatsLeft: claim.seatsLeft });
});
app.post("/api/beta/checkout", async (req, res) => {
  try {
    const tender = await tenderFromToken(tenderTokenFromHeader(req.headers["x-tender-token"]));
    if (!tender) throw Object.assign(new Error("Become a Tender first — the beta is Tenders' to buy into."), { status: 403 });
    if (await betaOwned(tender.id)) throw Object.assign(new Error("You have already bought in — your link plays the game now."), { status: 409 });
    const result = await createBetaCheckoutSession({
      headers: req.headers as Record<string, string | string[] | undefined>,
      tenderId: tender.id,
    });
    res.json(result);
  } catch (error) {
    const status = typeof (error as { status?: number }).status === "number" ? (error as { status: number }).status : 500;
    res.status(status).json({ error: error instanceof Error ? error.message : "Checkout could not begin." });
  }
});
// DONATE TO THE GAMEMAKER (Nigel, 2026-12-22): any amount,
// even $0.00, grants dimension access on the Tender's own
// account, recorded by the Stripe webhook.
app.get("/api/donate/status", async (req, res) => {
  const tender = await tenderFromToken(tenderTokenFromHeader(req.headers["x-tender-token"]));
  if (!tender) { res.status(403).json({ error: "Become a Tender first — the gift hangs on your account." }); return; }
  res.json({ granted: donationAccessGranted(tender.id) });
});
app.post("/api/donate/checkout", async (req, res) => {
  try {
    const tender = await tenderFromToken(tenderTokenFromHeader(req.headers["x-tender-token"]));
    if (!tender) throw Object.assign(new Error("Become a Tender first — the gift hangs on your account."), { status: 403 });
    const amountCents = Number((req.body as { amountCents?: unknown })?.amountCents);
    const result = await createDonationCheckoutSession({
      headers: req.headers as Record<string, string | string[] | undefined>,
      tenderId: tender.id,
      amountCents,
    });
    res.json(result);
  } catch (error) {
    const status = typeof (error as { status?: number }).status === "number" ? (error as { status: number }).status : 500;
    res.status(status).json({ error: error instanceof Error ? error.message : "Checkout could not begin." });
  }
});
// The code road (Nigel, ruled 2026-11-25): a one-time code, handed
// out by Nigel one per person, opens the same door the buy-in does.
// An owner is refused BEFORE the code is touched — their code stays
// good to give to another Tender.
app.post("/api/beta/redeem", async (req, res) => {
  const tender = await tenderFromToken(tenderTokenFromHeader(req.headers["x-tender-token"]));
  if (!tender) { res.status(403).json({ error: "Become a Tender first — the beta is Tenders' to buy into." }); return; }
  if (await betaOwned(tender.id)) { res.status(409).json({ error: "You have already bought in — your link plays the game now, and this code stays good for another Tender." }); return; }
  const code = typeof (req.body as { code?: unknown })?.code === "string" ? (req.body as { code: string }).code : "";
  if (!redeemBetaCode(tender.id, code)) { res.status(400).json({ error: "That code doesn't open the door — it may be mistyped, or already spent." }); return; }
  res.json({ owned: true });
});
app.post("/api/beta/enter", async (req, res) => {
  const token = tenderTokenFromHeader(req.headers["x-tender-token"]);
  const tender = await tenderFromToken(token);
  if (!tender || !token) { res.status(403).json({ error: "Become a Tender first — the beta is Tenders' to buy into." }); return; }
  if (!(await betaOwned(tender.id))) { res.status(403).json({ error: "The play door opens after the buy-in." }); return; }
  const secure = (req.headers["x-forwarded-proto"] as string | undefined) === "https";
  res.setHeader("Set-Cookie",
    `${PLAY_COOKIE}=${token}; Path=/play; HttpOnly; SameSite=Lax; Max-Age=${30 * 24 * 3600}${secure ? "; Secure" : ""}`);
  res.json({ url: "/play/" });
});

// MULTIPLAYER, BUILD 1 (Nigel, ruled 2026-11-27): ranked bouts
// against another Tender's real team, fought anytime. The door
// hangs on the Tender's own session exactly as the roster door
// does — the game sends its x-tender-token — and the ranked
// list stands only for Tenders who bought in.
app.get("/api/mp/tenders", async (req, res) => {
  try {
    const tender = await tenderFromToken(tenderTokenFromHeader(req.headers["x-tender-token"]));
    if (!tender) { res.status(403).json({ error: "Become a Tender first — ranked is Tenders playing Tenders." }); return; }
    res.json(await listMpTenders(tender.id));
  } catch (error) { sendError(res, error); }
});
app.post("/api/mp/start", async (req, res) => {
  try {
    const tender = await tenderFromToken(tenderTokenFromHeader(req.headers["x-tender-token"]));
    if (!tender) { res.status(403).json({ error: "Become a Tender first — ranked is Tenders playing Tenders." }); return; }
    const defenderId = Number((req.body as { defender_id?: unknown } | null)?.defender_id);
    res.json(await startMpMatch(tender, defenderId));
  } catch (error) { sendError(res, error); }
});
app.post("/api/mp/start-unranked", async (req, res) => {
  try {
    const tender = await tenderFromToken(tenderTokenFromHeader(req.headers["x-tender-token"]));
    if (!tender) { res.status(403).json({ error: "Become a Tender first — ranked is Tenders playing Tenders." }); return; }
    const companyName = (req.body as { company_name?: unknown } | null)?.company_name;
    res.json(await startUnrankedMpMatch(tender, typeof companyName === "string" ? companyName : ""));
  } catch (error) { sendError(res, error); }
});
app.post("/api/mp/report", async (req, res) => {
  try {
    const tender = await tenderFromToken(tenderTokenFromHeader(req.headers["x-tender-token"]));
    if (!tender) { res.status(403).json({ error: "Become a Tender first — ranked is Tenders playing Tenders." }); return; }
    const body = (req.body ?? {}) as { match_id?: unknown; token?: unknown; result?: unknown };
    res.json(await reportMpMatch(
      tender,
      Number(body.match_id),
      typeof body.token === "string" ? body.token : "",
      typeof body.result === "string" ? body.result : "",
    ));
  } catch (error) { sendError(res, error); }
});

// The buyers' play door itself, mounted before the static bundle so
// its guard — never the SPA fallback — answers /play/*. Every file
// request re-proves the session and the buy-in (beta.ts); everyone
// else meets a closed door with the way home.
if (existsSync(join(BETA_PLAY_DIR, "index.html"))) {
  app.use("/play", async (req, res, next) => {
    let buyer: unknown = null;
    try { buyer = await tenderFromPlayCookie(req.headers.cookie); } catch { buyer = null; }
    if (buyer) { next(); return; }
    res.status(403).type("html").send(
      "<!doctype html><meta charset=\"utf-8\"><title>Awokin Beta</title>" +
      "<body style=\"background:#07070d;color:#cfc7ae;font-family:Georgia,serif;text-align:center;padding:4rem 1rem\">" +
      "<h1 style=\"font-weight:normal\">The Awokin Beta</h1>" +
      "<p>This door opens for Tenders who have bought in.</p>" +
      "<p><a href=\"/\" style=\"color:#b89b5e\">Return to the homeland</a></p></body>");
  }, express.static(BETA_PLAY_DIR, { maxAge: "1d" }));
}

// EVENT-LOOP LAG, SERVED (Nigel, 2026-12-19): how long
// the one thread was too busy to answer at all — the
// number behind "the land did not respond", measured
// rather than argued. A 250 ms heartbeat records its own
// lateness; health serves the worst of the last minute.
let lagWorstMs = 0;
let lagWindowStart = Date.now();
let lagExpected = Date.now() + 250;
const lagTimer = setInterval(() => {
  const now = Date.now();
  lagWorstMs = Math.max(lagWorstMs, now - lagExpected);
  lagExpected = now + 250;
  if (now - lagWindowStart > 60000) { lagWindowStart = now; lagWorstMs = 0; }
}, 250);
lagTimer.unref?.();

app.get("/api/health", (_req, res) => res.json({ ok: true, dataDir: DATA_DIR, journalMode, synchronousMode, eventLoopLagWorstMs: Math.round(lagWorstMs), writeRate: writeRateSnapshot(), orders: orderReceiptStats(), soil: soilWriteStats(), socketOrders: socketOrderStats() }));

// THE ORDER STATUS ASK (Nigel, 2026-12-19): "did my order
// land?" answered from the receipt alone — one indexed
// row, no settle, no land work — so the answer comes even
// while the land is too busy to carry the order itself.
// Identity resolves exactly as the order door resolves it,
// room seat included, so a mark names its giver's order
// and no one else's.
app.get("/api/order-status", async (req, res) => {
  try {
    const id = typeof req.query.id === "string" && ORDER_ID_RE.test(req.query.id) ? req.query.id : null;
    if (!id) { res.status(400).json({ error: "Name the order mark." }); return; }
    const tenderToken = tenderTokenFromHeader(req.headers["x-tender-token"])
      ?? tenderTokenFromHeader(cookieValue(req.headers.cookie, "awoken_tender"));
    const tender = await tenderFromToken(tenderToken);
    const seat = resolveRoomSeat(typeof req.headers["x-room-seat"] === "string" ? req.headers["x-room-seat"] : null);
    const roomCode = seat && (seat.watcher || (tender && seat.tenderId === tender.id)) ? seat.code : null;
    const actor = tender ? `tender:${tender.id}` : (visitorIdFromHeader(req.headers["x-visitor-id"]) ?? "anon");
    res.json(orderStatus(`${actor}:${roomCode ? `room:${roomCode}:` : ""}${id}`));
  } catch (error) {
    sendError(res, error);
  }
});

// THE EXPORT DOOR (2026-10-26): the Keeper's read-only road out for
// the living world — manifest, a consistent app.db snapshot, and the
// blob store object by object. It exists only while EXPORT_TOKEN is
// set in the environment; unset, its routes answer 404.
registerExportDoor(app);

// THE TABLE (Discord Activity): config + sign-in routes — registered
// before the static bundle below, whose SPA fallback would otherwise
// answer /api/table/* with index.html. The room socket mounts after
// listen (registerTableSocket, at the foot of this file).
registerTableRoutes(app);
registerRoomRoutes(app);

// CONTINUOUS MOVEMENT (Nigel, 2026-12-18): the 10 Hz
// delta-only position stream. Auth is the snapshot reads'
// own resolution, word for word: tender token header or
// remembered cookie, visitor mark, room seat naming the
// land (watchers may read, as they may read getTerritory).
const resolveMovementLand = async (headers: DispatchHeaders): Promise<string> => {
  const tenderToken = tenderTokenFromHeader(headers["x-tender-token"])
    ?? tenderTokenFromHeader(cookieValue(headers.cookie, "awoken_tender"));
  const tender = await tenderFromToken(tenderToken);
  const seat = resolveRoomSeat(typeof headers["x-room-seat"] === "string" ? headers["x-room-seat"] : null);
  if (seat && (seat.watcher || (tender && seat.tenderId === tender.id))) return seat.landOwnerKey;
  if (tender) return tenderOwnerKey(tender.id);
  return visitorIdFromHeader(headers["x-visitor-id"]) ?? SINGLE_OWNER;
};
registerMovementStream(app, async (req) => resolveMovementLand(req.headers));

// Legal pages — Discord requires a public Privacy Policy and Terms of
// Service for the Activity's application. Plain pages, served before
// the SPA fallback so /privacy and /terms are truly themselves.
app.get("/privacy", (_req, res) => res.sendFile(resolve(process.cwd(), "server", "public", "legal", "privacy.html")));
app.get("/support", (_req, res) => res.sendFile(resolve(process.cwd(), "server", "public", "legal", "support.html")));
app.get("/terms", (_req, res) => res.sendFile(resolve(process.cwd(), "server", "public", "legal", "terms.html")));
app.get("/card-border/birth.png", (_req, res) => res.sendFile(resolve(process.cwd(), "server", "public", "card-border-birth.png")));

// Static client bundle (built by `npm run build:client` into client/dist).
const clientDist = resolve(process.cwd(), "client", "dist");
if (existsSync(join(clientDist, "index.html"))) {
  app.use("/music", express.static("server/public/music", { maxAge: "7d" }));
  app.use(express.static(clientDist, { maxAge: "1d", index: false }));
  // THE TABLE (Discord Activity) has its own page; every other path is
  // the Awoken app. Discord launches an Activity at the app's URL root
  // with ?frame_id=… in the query — that marker is the Table's door at
  // the root, so the standard root URL mapping opens the room while
  // the plain site root serves the Awoken app as ever.
  app.get("/table", (_req, res) => {
    const page = join(clientDist, tableDoorMode() === "control" ? "control.html" : "table.html");
    res.sendFile(existsSync(page) ? page : join(clientDist, "index.html"));
  });
  app.get("/", (req, res) => {
    const page = join(clientDist, tableDoorMode() === "control" ? "control.html" : "table.html");
    if (req.query.frame_id && existsSync(page)) res.sendFile(page);
    else res.sendFile(join(clientDist, "index.html"));
  });
  app.get("*", (_req, res) => res.sendFile(join(clientDist, "index.html")));
} else {
  app.get("/", (_req, res) => res.status(503).json({ error: "Client not built. Run `npm run build:client` first." }));
}

// One-time XP re-curve reconciliation (2026-10-13): before serving, make
// sure every Awoken already holds the stat points and milestone deeds the
// gentler curve says it crossed. Idempotent; a failure logs and leaves the
// flag unset so the next boot retries.
try {
  await reconcileXpRecurve();
} catch (err) {
  console.error("[xp] re-curve reconciliation failed; will retry next boot:", err);
}

// Stat-point cadence reconciliation (2026-10-14): every-3-levels top-up for
// Awoken who leveled under the old 1-per-10 law. Idempotent; failure leaves
// the flag unset so the next boot retries.
try {
  await reconcileStatEvery3();
} catch (err) {
  console.error("[xp] stat-cadence reconciliation failed; will retry next boot:", err);
}

// THE CONVERSION (the loot table fix, 2026-10-25): standing stacks of the
// invented goods become the twelve of record, counts preserved (Nigel,
// ruled 19:04). Idempotent — once no invented key stands it does nothing.
try {
  const moved = convertInventedStacks();
  if (moved.length) console.log(`[drops] converted ${moved.length} invented stack(s) to the twelve of record.`);
} catch (err) {
  console.error("[drops] stack conversion failed; will retry next boot:", err);
}

const port = Number(process.env.PORT ?? 3000);
const server = app.listen(port, () => {
  console.log(`Awoken Generator (standalone) listening on :${port}`);
  console.log(`Data directory: ${DATA_DIR}`);
  if (workshopLockEnabled()) {
    console.log("[workshop] locked — the workshop face and its tools require the workshop password.");
  } else {
    console.warn(
      "[workshop] WARNING: WORKSHOP_PASSWORD is not set — the workshop face and its tools are OPEN to anyone with the URL. " +
      "Set WORKSHOP_PASSWORD in the environment (Railway variables) to lock it."
    );
  }
});

// THE TABLE (Discord Activity): the room socket rides the same server
// — same roof, same database (design §6).
registerTableSocket(server);

// SOCKET ORDERS (command-delay fix 3): the movement stream's
// socket road — 10 Hz places plus the terraform/loot/company
// order channel, instant ack, receipt semantics, through the
// one dispatcher above. The SSE stream and HTTP door stand.
registerMovementSocket(server, {
  resolveLandKey: resolveMovementLand,
  dispatchOrder: async (headers, action, args, orderId) => {
    const outcome = await dispatchAction(action as ActionName, args, headers, orderId);
    return { status: outcome.status, body: outcome.body, replay: outcome.replay };
  },
});

// THE MASTER CLOCK (Nigel, 2026-10-28): the homeland's
// standing timer starts with the server — every land
// settles in the right order, read or no read.
startMasterClock();
