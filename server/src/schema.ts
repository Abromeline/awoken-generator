import { integer, primaryKey, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const layerAssets = sqliteTable("layer_assets", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  category: text("category", {
    enum: ["background", "legs", "arms", "body", "aura", "aspect", "accessory", "head"],
  }).notNull(),
  rarity: text("rarity", {
    enum: ["common", "uncommon", "rare", "mythic"],
  }).notNull(),
  power: integer("power"),
  toughness: integer("toughness"),
  element: text("element"),
  imageBlobKey: text("image_blob_key").notNull(),
  mimeType: text("mime_type").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const awakened = sqliteTable("awakened", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().default("Unnamed Awokin"),
  // The minted name (Nigel, 2026-10-18): the name this creature was
  // born with, stamped at every mint and never rewritten — a rename
  // changes `name` (the given name) only, so the card carries both.
  mintedName: text("minted_name"),
  imageBlobKey: text("image_blob_key").notNull(),
  compositionJson: text("composition_json").notNull().default("[]"),
  collection: text("collection", { enum: ["tender", "workshop"] }).notNull().default("workshop"),
  ownerName: text("owner_name").notNull().default("Nigel"),
  // Which Tender (or soft visitor) this belongs to. NULL = legacy shared
  // Tender-master-collection rows, visible to everyone.
  ownerKey: text("owner_key"),
  identityKey: text("identity_key").notNull().default("legacy"),
  iteration: integer("iteration").notNull().default(0),
  flavorText: text("flavor_text").notNull().default("Every form begins as scattered matter."),
  // Stories shared to the Confluence: each grants +1/+1, max 3.
  storyCount: integer("story_count").notNull().default(0),
  // Born on the field (purified land), not through Wake One. Marked with gold tree.
  fieldBorn: integer("field_born").notNull().default(0),
  // The greeting Awoken (Nigel, 2026-10-20): the first one, who met
  // this Tender at the door and joined the collection unasked. It is
  // the Tender's personal guide for the whole road — the margin
  // teacher is THIS individual, pinned by this mark.
  greeter: integer("greeter").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  dispersedUntil: integer("dispersed_until", { mode: "timestamp_ms" }),
  // Experience: XP from battles, level = floor(sqrt(xp/100)), stat point every 10 levels
  experience: integer("experience").notNull().default(0),
  // Unassigned stat points earned from levels
  statPoints: integer("stat_points").notNull().default(0),
  // Growth made permanent (Nigel, 2026-10-15): stat points the tender
  // has SPENT into this Awoken, tracked apart from aspect bonuses so
  // the card's litany can show what levels built.
  spentPower: integer("spent_power").notNull().default(0),
  spentToughness: integer("spent_toughness").notNull().default(0),
  // Bonus stats from assigned points
  bonusPower: integer("bonus_power").notNull().default(0),
  bonusToughness: integer("bonus_toughness").notNull().default(0),
});

// Tender champion: their favorite Awoken, displayed in the Hall of Legends.
export const tenderChampions = sqliteTable("tender_champions", {
  ownerKey: text("owner_key").primaryKey(),
  awakenedId: integer("awakened_id").notNull(),
});

// Hall of Legends: notable deeds by Awoken.
export const awokenLegends = sqliteTable("awoken_legends", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  awakenedId: integer("awakened_id").notNull(),
  ownerKey: text("owner_key").notNull(),
  deed: text("deed", { enum: ["wave_survived", "curse_broken", "battle_won", "level_10", "level_20", "level_30"] }).notNull(),
  count: integer("count").notNull().default(1),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// Confluence encounters: two Tenders pool Awoken from hand against a shared wave.
// No territory gained — only experience.
export const confluenceSessions = sqliteTable("confluence_sessions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  code: text("code").notNull().unique(),
  hostKey: text("host_key").notNull(),
  guestKey: text("guest_key"),
  status: text("status", { enum: ["waiting", "ready", "battle", "done"] }).notNull().default("waiting"),
  wavePower: integer("wave_power").notNull().default(10),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// Awoken committed to a confluence (from hand only)
export const confluenceRoster = sqliteTable("confluence_roster", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  sessionId: integer("session_id").notNull(),
  ownerKey: text("owner_key").notNull(),
  awakenedId: integer("awakened_id").notNull(),
});

// Conceived victory twins: generated on confluence victory, claimed via birth popup.
export const confluenceTwins = sqliteTable("confluence_twins", {
  sessionId: integer("session_id").primaryKey(),
  name: text("name").notNull(),
  imageBlobKey: text("image_blob_key").notNull(),
  compositionJson: text("composition_json").notNull(),
  flavorText: text("flavor_text").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// Stories Tenders tell about their Awoken. Sharing to the Confluence is
// what grants the power-up: each story is +1/+1, max 3 per Awoken.
export const awokenStories = sqliteTable("awoken_stories", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  awakenedId: integer("awakened_id").notNull(),
  tenderId: integer("tender_id").notNull(),
  storyText: text("story_text").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  // Set when the Tender chooses to send this telling to Discord via the
  // Voice (2026-10-15). A story is sent at most once; null = still personal.
  sentAt: integer("sent_at", { mode: "timestamp_ms" }),
});

// Standalone-only: minimal blob index replacing the runtime blob store.
export const blobIndex = sqliteTable("blob_index", {
  key: text("key").primaryKey(),
  objectId: text("object_id").notNull(),
  contentType: text("content_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  createdAtMs: integer("created_at_ms").notNull(),
});

// Wake-credit ledger. Single implicit owner ("tender") for now; user_id is
// here so per-Tender balances work the day accounts exist.
export const creditLedger = sqliteTable("credit_ledger", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: text("user_id").notNull().default("tender"),
  delta: integer("delta").notNull(),
  reason: text("reason").notNull(),
  reference: text("reference"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Tiny key/value store (e.g. the lazily created Stripe customer id).
export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

// Welcome ritual: one row per browser-visitor (localStorage UUID, soft
// identity until Tender accounts exist). Keys the free-wake state.
export const visitors = sqliteTable("visitors", {
  visitorId: text("visitor_id").primaryKey(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  welcomeWakesGranted: integer("welcome_wakes_granted").notNull().default(0),
  welcomeClaimed: integer("welcome_claimed").notNull().default(0),
  lastFreeWakeAt: integer("last_free_wake_at", { mode: "timestamp_ms" }),
  // THE DOOR (ENTRANCE BUILD 1, Nigel's build word 2026-11-01):
  // accounts claimed through the new entrance carry the mark on
  // this record — entrance = 1, with the door's step, the chosen
  // starting spell, and the AWARD POOL (the original 20, held as
  // theirs but 0 spendable until Build 2's tutorial sections pay
  // them out). Every account without the mark is LEGACY and walks
  // the old road exactly; these columns read 0 / null for them.
  entrance: integer("entrance").notNull().default(0),
  entranceStep: text("entrance_step"),
  entranceSpell: text("entrance_spell"),
  entranceAwardPool: integer("entrance_award_pool").notNull().default(0),
  // THE DISCORD DOOR AMENDMENT (Nigel's ruling, 2026-11-08):
  // WHICH door laid the mark — "discord" when the account was
  // claimed through the Discord door (TableIntro's begin road),
  // null for the homeland door and for every account marked
  // before this record stood. The mark's consequences are the
  // same on both doors; this names the road home for the one
  // face that needs it: the Table, which shows a Discord-first
  // Tender the way back to the tutorial at home.
  entranceDoor: text("entrance_door"),
});

// Self-serve Tender accounts: a secret code + password. No email, no OAuth.
// The code is the Tender's identity; tender_name is chosen at the naming
// ritual (first creature entering the deck).
export const tenders = sqliteTable("tenders", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  code: text("code").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  tenderName: text("tender_name"),
  email: text("email"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// THE AWOKIN BETA (Nigel, ruled 2026-11-25): one row per Tender who
// has bought into the tournament. The Stripe session id is unique, so
// a webhook delivered twice grants once. No row, no play door.
export const betaEntitlements = sqliteTable("beta_entitlements", {
  tenderId: integer("tender_id").primaryKey(),
  stripeSessionId: text("stripe_session_id").notNull().unique(),
  purchasedAt: integer("purchased_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// REDEEM CODES (Nigel, ruled 2026-11-25): one-time codes, one per
// person, minted in a batch by the Keeper (scripts/mint-beta-codes.mjs)
// and handed out by Nigel. A code stands unspent until its row names
// the Tender who redeemed it; redemption and the entitlement grant
// land in one transaction, so a code can never open two doors.
export const betaCodes = sqliteTable("beta_codes", {
  code: text("code").primaryKey(),
  redeemedBy: integer("redeemed_by"),
  redeemedAt: integer("redeemed_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// MULTIPLAYER, BUILD 1 (Nigel, ruled 2026-11-27 — all three
// matchmaking shapes are necessary; this is the first): a ranked
// bout against another Tender's real team, fought anytime. The
// start deals a one-use token; the report that carries it back
// closes the match and names the winner. The tenders list's
// standings are counted from the finished rows here — nothing
// else writes this table. mode names the source: 'async' for a
// tender's team fought anytime, 'unranked' for the Unranked
// climb against a champion company (defenderId null,
// opponentName set). kind carries Nigel's
// two-ranks ruling (2026-11-27): 'ai' for a bout against a team
// the game drives (this build — the record it writes is the AI
// rank, for both Tenders), 'live' reserved for the tender-
// against-tender bouts to come (the player rank).
export const mpMatches = sqliteTable("mp_matches", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  challengerId: integer("challenger_id").notNull(),
  // Null when the opponent is a champion company (the Unranked
  // climb) — then opponentName carries the company's name.
  defenderId: integer("defender_id"),
  opponentName: text("opponent_name"),
  mode: text("mode").notNull(),
  kind: text("kind").notNull(),
  token: text("token").notNull().unique(),
  status: text("status").notNull(),
  winnerId: integer("winner_id"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  finishedAt: integer("finished_at", { mode: "timestamp_ms" }),
});

// Password-reset seals (Nigel, 2026-10-19 — email reset links): one
// row per asked-for reset. Only the token's HASH is held; the token
// itself travels once, inside the emailed link, and dies on use or
// after an hour.
export const tenderPasswordResets = sqliteTable("tender_password_resets", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  tenderId: integer("tender_id").notNull(),
  tokenHash: text("token_hash").notNull(),
  expiresAt: integer("expires_at").notNull(),
  usedAt: integer("used_at"),
  createdAt: integer("created_at").notNull(),
});

// Friendships between Tenders.
export const friendships = sqliteTable("friendships", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  requesterKey: text("requester_key").notNull(),
  addresseeKey: text("addressee_key").notNull(),
  status: text("status", { enum: ["pending", "accepted", "declined"] }).notNull().default("pending"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// Messages between friends only.
export const friendMessages = sqliteTable("friend_messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  senderKey: text("sender_key").notNull(),
  receiverKey: text("receiver_key").notNull(),
  text: text("text").notNull(),
  readAt: integer("read_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// The workshop→tender inbox (ruled 2026-10-20): one-way
// letters from the workshop to one tender, addressed by
// owner key; read_at stamps the tender's own opening.
export const tenderMessages = sqliteTable("tender_messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  body: text("body").notNull(),
  sentAt: integer("sent_at").notNull(),
  readAt: integer("read_at"),
});

// Referral codes: invite a brand new player with a shareable link.
// Accepting births a twin Awoken (with duplicate empowerment bonus).
export const referralCodes = sqliteTable("referral_codes", {
  code: text("code").primaryKey(),
  inviterKey: text("inviter_key").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// Wake gift codes: minted by The Ancient Creator (Nigel, in the workshop),
// each redeemable exactly once by a signed-in Tender for +1 wake.
export const wakeCodes = sqliteTable("wake_codes", {
  code: text("code").primaryKey(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  redeemedBy: text("redeemed_by"),
  redeemedAt: integer("redeemed_at", { mode: "timestamp_ms" }),
  revoked: integer("revoked").notNull().default(0),
});

// Gifts from The Ancient Creator: one row per gift (workshop button, gift
// code, or aspect-point grant). Unseen rows (seen_at NULL) surface the
// "...another seed grows" notice on the Tender's next visit.
export const creatorGifts = sqliteTable("creator_gifts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  source: text("source", { enum: ["button", "code", "aspect"] }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  seenAt: integer("seen_at", { mode: "timestamp_ms" }),
});

// DB-backed sessions so logins survive restarts. The token lives in
// the Tender's localStorage, sent as X-Tender-Token; the row holds
// only `h1:` + sha256 of it, never the token itself (2026-12-03).
// created_at is renewed on use — the session's twelve months run
// from its last use, not its minting.
export const tenderSessions = sqliteTable("tender_sessions", {
  token: text("token").primaryKey(),
  tenderId: integer("tender_id").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Workshop unlock tokens, remembered per device (2026-12-03): the row
// holds only the sha256 of the token the device keeps, so the unlock
// survives server restarts and deploys like a Tender sign-in does.
// last_seen_at renews on use — the token's twelve months run from
// its last use; locking the workshop deletes the row.
export const workshopSessions = sqliteTable("workshop_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  lastSeenAt: integer("last_seen_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Awoken generated but not yet claimed: the first-visit "welcome" greeting
// and the 4-hourly "free" wake each get their own slot. While a row exists
// here, the awakened record is held out of every deck until claimed.
export const pendingWelcomes = sqliteTable("pending_welcomes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  visitorId: text("visitor_id").notNull(),
  slot: text("slot", { enum: ["welcome", "free"] }).notNull(),
  awakenedId: integer("awakened_id").notNull(),
  respinsUsed: integer("respins_used").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// THE WHISPER'S FRONT-SCREEN LESSONS (Nigel, 2026-10-23 23:23;
// the shape law 23:37): one row per front-screen lesson a Tender
// (or a pre-claim visitor, keyed by their visitor id — the honest
// identity the front screen already carries before a claim) has
// been served. A lesson fires once, at its system's first touch,
// and never again: this table is that registry, server-side like
// every other per-Tender seen/taught state (visitors, pending
// welcomes, creator gifts' seen_at). owner_key follows the
// standing convention: "tender:<id>" for a claimed Tender, the
// raw visitor id for a soft visitor.
export const frontLessonsSeen = sqliteTable("front_lessons_seen", {
  ownerKey: text("owner_key").notNull(),
  lessonKey: text("lesson_key").notNull(),
  seenAt: integer("seen_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
}, (t) => [primaryKey({ columns: [t.ownerKey, t.lessonKey] })]);

// THE AWARD ROAD (ENTRANCE BUILD 2, 2026-11-02; Nigel's build
// word 2026-11-01): the entrance account's four tutorial
// sections and the act-ledger that proves them. A section row
// exists only once the server has verified the section's acts
// and paid its five wakes from the award pool (visitors'
// entrance_award_pool); `paid` flips only with the credit
// grant itself, so a completion is paid exactly once. The
// events table is the road's witness: one row per real act,
// written by the standing actions at the moment they execute
// (a navigation surface opened, an order given, a battle
// fought in the living battle, the beacon lit or doused by
// the Tender's own hand, the door's spell cast true) — never
// by a client's say-so about the past.
export const entranceRoadSections = sqliteTable("entrance_road_sections", {
  ownerKey: text("owner_key").notNull(),
  section: integer("section").notNull(),
  completedAt: integer("completed_at").notNull(),
  paid: integer("paid").notNull(),
}, (t) => [primaryKey({ columns: [t.ownerKey, t.section] })]);

export const entranceRoadEvents = sqliteTable("entrance_road_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  kind: text("kind").notNull(),
  detail: text("detail"),
  at: integer("at").notNull(),
});

// Tender decks: named gatherings of Awoken, each with a chosen face card.
// Decks belong to one owner key (a Tender account, or a soft visitor).
// Membership lives in deck_cards; the awakened rows themselves are never
// touched by deck operations.
export const decks = sqliteTable("decks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  name: text("name").notNull(),
  faceCardId: integer("face_card_id"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const deckCards = sqliteTable("deck_cards", {
  deckId: integer("deck_id").notNull(),
  awakenedId: integer("awakened_id").notNull(),
  addedAt: integer("added_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Territory: the Tender's land. Each tile has axial coords (q, r),
// an element, and may be cursed (Unraveling-held) or sparked (fire-touched).
// Tiles belong to one Tender; the deck IS the territory.
// Aspects earned through binding attunement. Consumed when equipped at level 3.
export const aspectInventory = sqliteTable("aspect_inventory", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  aspectAssetId: integer("aspect_asset_id").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().defaultNow(),
});

// Per-element attunement pool from binding Awoken. Fills → aspect is born.
export const aspectAttunement = sqliteTable("aspect_attunement", {
  ownerKey: text("owner_key").notNull(),
  element: text("element", { enum: ["tide", "sky", "stone", "root", "fire"] }).notNull(),
  points: real("points").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  // Realized-rate measurement: lifetime gains never decrease (births only
  // spend `points`), and a periodic sample turns gain deltas into an
  // honest points/hour figure that reflects every feeding system.
  lifetimeGains: real("lifetime_gains").notNull().default(0),
  sampleGains: real("sample_gains").notNull().default(0),
  sampledAt: integer("sampled_at", { mode: "timestamp_ms" }),
  displayRate: real("display_rate").notNull().default(0),
}, (t) => [primaryKey({ columns: [t.ownerKey, t.element] })]);

// THE INVENTORY (the drop table, ruled 2026-10-23; built
// 2026-10-25): the travelling player inventory — one row
// per stack the Tender carries. item_key names the good
// ("rune-shard", "reagent:<good>", "relic:<fx verb>"); the
// inventory holds 30 different stacks, a stack up to 100.
export const tenderInventory = sqliteTable("tender_inventory", {
  ownerKey: text("owner_key").notNull(),
  itemKey: text("item_key").notNull(),
  qty: integer("qty").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, (t) => [primaryKey({ columns: [t.ownerKey, t.itemKey] })]);

// THE PACK (the loot table fix, 2026-10-25): a homeland
// Tender's unclaimed fell drops — one row per standing
// entry: an energy sum, an element's attunement drizzle,
// or an item stack, gathered until she clicks it into
// her inventory, purse or pools.
export const tenderPack = sqliteTable("tender_pack", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  kind: text("kind").notNull(),
  itemKey: text("item_key"),
  element: text("element"),
  qty: real("qty").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().defaultNow(),
});

// The visible moment of each homeland fell — where the
// dark stood and what sprang out of it — drained once by
// the next territory read so the client can fly the
// drop faces to the Tender.
export const dropEvents = sqliteTable("drop_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  payload: text("payload").notNull(),
  seen: integer("seen").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().defaultNow(),
});

// The drop table's spoken ledger: one unseen line per
// felled enemy, drained by the next territory read so the
// map can speak what the dark left behind, exactly once.
export const dropNotices = sqliteTable("drop_notices", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  line: text("line").notNull(),
  seen: integer("seen").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().defaultNow(),
});

// The Grimoire's attunement ledger (Nigel, 2026-10-20;
// the slots, 2026-10-21): the filled slots of one element
// standing in one page of the book for one Tender — a page
// holds eight slots in all, each filled at 4 points of its
// element, and every cast of that page carries the filled
// slots of the cast's element. (The standing depth this
// table kept for one unshipped night is gone; no player
// state ever stood in it, so the column is renamed, not
// converted.)
export const grimoireAttunements = sqliteTable("grimoire_attunements", {
  ownerKey: text("owner_key").notNull(),
  spellKey: text("spell_key").notNull(),
  element: text("element", { enum: ["tide", "sky", "stone", "root", "fire"] }).notNull(),
  slots: integer("slots").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, (t) => [primaryKey({ columns: [t.ownerKey, t.spellKey, t.element] })]);

// SPELL POINTS CONDENSED FROM SHADOW MATTER (Nigel,
// 2026-11-03): "spells should only be available if spell
// points have been spent to cast them" — a page of the
// Grimoire is castable only once it stands UNLOCKED for its
// Tender, and unlocking costs 1 spell point. Points are
// condensed from Shadow Matter at a ladder price (the first
// point free; then 500, 1,000, 2,000, 5,000, 7,000, 10,000,
// 13,000, 16,000, and +3,000 a point thereafter), fed into
// the book's vial a click at a time. spell_point_state is
// the vial + the earned count; spell_unlocks is the ledger
// of pages woken (presence IS the unlock, permanent);
// spell_point_ledger is the written record — the free
// grant, one condensing record per milestone, one record
// per unlock. The door's granted spell stands outside all
// of this (visitors.entrance_spell, its own record).
export const spellPointState = sqliteTable("spell_point_state", {
  ownerKey: text("owner_key").primaryKey(),
  pointsEarned: integer("points_earned").notNull().default(1),
  vialFed: real("vial_fed").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const spellUnlocks = sqliteTable("spell_unlocks", {
  ownerKey: text("owner_key").notNull(),
  spellKey: text("spell_key").notNull(),
  unlockedAt: integer("unlocked_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, (t) => [primaryKey({ columns: [t.ownerKey, t.spellKey] })]);

export const spellPointLedger = sqliteTable("spell_point_ledger", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  kind: text("kind").notNull(),
  shadowMatter: real("shadow_matter").notNull().default(0),
  spellKey: text("spell_key"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// THE PARTY (Nigel, 2026-10-20; built 2026-10-21): one row
// per Awokin standing in a Tender's party. Membership is a
// fact about the Tender and the creature — it stands in the
// party on the Zodiac tab, follows the Tender on either
// ground, and leaves the party when it is given orders. The
// deck hosts the whole roster; the party is drawn from it,
// and its width is the band law (companyCapFor).
export const tenderParty = sqliteTable("tender_party", {
  ownerKey: text("owner_key").notNull(),
  awakenedId: integer("awakened_id").notNull(),
  addedAt: integer("added_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, (t) => [primaryKey({ columns: [t.ownerKey, t.awakenedId] })]);

// SAVED COMPANIES (Nigel, 2026-12-26): named groups that
// travel, work and fight together; the leader's face is
// the mascot. Membership and bonuses live in companies.ts.
export const tenderCompanies = sqliteTable("tender_companies", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  name: text("name").notNull(),
  leaderAwakenedId: integer("leader_awakened_id"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const tenderCompanyMembers = sqliteTable("tender_company_members", {
  companyId: integer("company_id").notNull(),
  awakenedId: integer("awakened_id").notNull(),
  addedAt: integer("added_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
}, (t) => [primaryKey({ columns: [t.companyId, t.awakenedId] })]);

// Glyph library: SVG symbols for elements, magic, hexes, buffs. Used throughout the game.
export const glyphs = sqliteTable("glyphs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  category: text("category", { enum: ["element", "magic", "hex", "buff"] }).notNull(),
  name: text("name").notNull(),
  svgData: text("svg_data").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().defaultNow(),
});

export const territoryTiles = sqliteTable("territory_tiles", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  q: integer("q").notNull(),
  r: integer("r").notNull(),
  element: text("element", {
    enum: ["tide", "sky", "stone", "root", "neutral", "fire"],
  }).notNull().default("neutral"),
  cursed: integer("cursed").notNull().default(1),
  spark: integer("spark").notNull().default(0),
  hp: integer("hp").notNull().default(10),
  /* THE GRASS PASSIVE (Nigel, 2026-11-10): the sprigs of
     grass standing on this tile — a REAL count for whole
     sprigs, the fraction banked beneath it (standing grows
     grass slowly, and partial growth is not lost). Every
     ten whole sprigs grant the tile +1 HP, added into `hp`
     itself by the settle as they ripen; the gift is derived
     from this count (floor(sprigs / 10)), never stored
     apart. The tufts stand until damage breaks them ALL at
     once — the count falls to 0 in that one blow and the
     gift leaves with them; partial damage never thins the
     count. Cursed ground grows nothing and keeps none.
     THE SPRIGS FILL (Nigel, 2026-11-30): a tile that
     becomes root and purified is dealt the baseline stand
     at birth (grantRootSprigBaseline in actions.ts;
     standing root ground was backfilled once, in
     store.ts), and growth stops at the full stand of 60.
     The baseline was raised to the full stand itself —
     60 — on 2026-12-02, with a second run-once backfill
     (sprig_root_baseline_v2) dealing the raise. */
  sprigs: real("sprigs").notNull().default(0),
  building: text("building"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  // 48h passive purification timer: last time this tile was considered for
  // passive purification. Null = never attempted.
  lastPassiveAt: integer("last_passive_at", { mode: "timestamp_ms" }),
  // XYZ grid: terrain height level. 0 = base. Future terraforming mechanic.
  height: integer("height").notNull().default(0),
  // Terrain attunement (Nigel, 2026-10-14): the 30-point flux. A tile's
  // element is held by a 10-point bank; Awoken standing on the tile pour
  // their dominant element's points into the bank, point for point.
  // 10 points carry a tile from its element to neutral, 10 more from
  // neutral to the pressing element, and pressure matching the current
  // element refills its bank — the shepherd's hold. No Awoken, no change:
  // the land is locked in its flux until one is near.
  attunePoints: real("attune_points").notNull().default(0),
  attuneElement: text("attune_element"),
  // TERRAIN MIXING (Nigel, 2026-10-25): a tile holds ALL its elements
  // at once — the per-element ledger, JSON {"sky":n,"stone":n,"tide":n,
  // "root":n} of points (fractional: the standing press lays fractions
  // of a point per hour). Presence presses ADDITIVELY by the sum of an
  // Awoken's parts into each element's own line; nothing nets out and
  // nothing erodes. NULL = not yet seeded: the ledger is seeded once
  // from what the tile already holds (its standing element, its tray
  // stack, its old bank — see mixLedgerOf in actions.ts), so no tile
  // loses anything in the change of law. The old bank fields above
  // remain as the seed's source and are written no more. Fire stands
  // OUT of the terrain ledger: no Fire texture exists in his sheet,
  // and Fire's place on terrain is an open pencil.
  mixPoints: text("mix_points"),
  // THE RISE BANK (Amendments 24 + 25; bank fate answered
  // 2026-12-10): JSON Root/Tide/Air/Rock sets banked from
  // ready columns toward the whole tile's 40. Fire never
  // counts. Full means ready, not risen. NULL = zero.
  riseBank: text("rise_bank"),
  // The day-long quest clock (Nigel, 2026-10-16): when the standing
  // company's press was last settled on this tile. The press accrues
  // by the hour while the company stands (see the settle in
  // getTerritory); null while no company stands — no presence, no
  // accrual, and the clock restarts when a company returns.
  attuneAnchorAt: integer("attune_anchor_at", { mode: "timestamp_ms" }),
  // Terraforming trays (Nigel, 2026-10-15): a purified hex is a STACK
  // of trays, Z = total trays, cap 6. sealedTrays counts the trays
  // that filled to 30 and sealed as the hex's element; growPoints is
  // the one growing tray's attunement (0–30), born at the bottom of
  // the stack; topPoints is the top tray's remaining points when it
  // has been wounded (null = whole — and points ARE hit points: a
  // sealed top holds 30). height (above) is maintained by the tray
  // engine as the stack's total tray count.
  sealedTrays: integer("sealed_trays").notNull().default(0),
  growPoints: real("grow_points").notNull().default(0),
  topPoints: real("top_points"),
  // THE BUILDING SYSTEM (Nigel, 2026-10-19): land is CREATED,
  // hex by hex, through four elemental stages — stone coalesces,
  // root weaves, tide lakes or sky raises, fire bakes or lowers —
  // each stage filled by pours of 10 (aspect points from the
  // Tender, fast; a standing company's press, slow). z is the
  // tile's plane: 0 = the ground; 1 = a floating isle, raised by
  // the sky branch, with a NEW TILE born beneath it at z 0 (the
  // born-underneath law — neutral as first written, CURSED
  // since the terrain mixing law of 2026-10-25, whose Air lift
  // raises natural tiles the same way). buildStage: 0 = natural tile;
  // 1..4 = the stage now filling (coalesce/weave/branch/fire —
  // walkable once stage 1 completes); 5 = a finished work.
  // buildPoints is the fill of the stage now filling (0–30).
  // buildBranch is chosen at stage 3 ("tide" | "sky"); the fire
  // finish is baked (sealed cell, charge held) or lowered (deep
  // yield). bankPaid counts the terrain-bank points this tile's
  // stages have paid, so a fallen tile takes exactly its own
  // gift back out of the vessel.
  z: integer("z").notNull().default(0),
  buildStage: integer("build_stage").notNull().default(0),
  buildPoints: real("build_points").notNull().default(0),
  buildBranch: text("build_branch"),
  baked: integer("baked").notNull().default(0),
  lowered: integer("lowered").notNull().default(0),
  buildFinish: text("build_finish"),
  buildCharge: real("build_charge").notNull().default(0),
  bankPaid: integer("bank_paid").notNull().default(0),
  // Curse HP: attacks dwindle this; at 0 the tile becomes neutral.
  curseHp: integer("curse_hp"),
  curseMaxHp: integer("curse_max_hp"),
  // PURIFY (Nigel, 2026-11-15): the fractional thickness a
  // purify has worn off this curse and not yet folded into
  // curse_hp — whole points fold as they complete, and the
  // fraction persists on the tile across pauses and across
  // purifiers, so a half-worn curse is never forgotten.
  curseDrain: real("curse_drain").notNull().default(0),
  // CUT AND LEVITATE (Nigel, 2026-12-06; design Amendments 2
  // and 19): the settled rubble standing on this hex — whole
  // tray-levels of real terrain a thrown peak left where it
  // shattered and settled. It is a difference the voxel face
  // adds over the tile's own stack (voxelGen reads it as the
  // column's rubble stretch); it is NOT trays — no element
  // claims it, no press grows it, and the stack self-heal
  // never zeroes it, because thrown rock rests where it fell,
  // on cursed ground as on clean. Only a landing writes it.
  rubbleHeight: integer("rubble_height").notNull().default(0),
  // FIRE IMBUIED INTO THE LAND (Nigel, 2026-12-06, Amendment
  // 26 as corrected): the fire attunement worked into this
  // tile's ground — points of fire a fire attune laid into
  // the land itself, where it stays. It is NOT a terrain
  // ledger line: fire holds no line in mix_points, turns no
  // label, grows no tray. Its work is support — ground
  // imbued with fire floats easier, so a peak cut from it
  // (and, when bastion flight comes, a bastion standing on
  // it) is cheaper to keep aloft. No decay is ruled and none
  // is taken; the count only grows, by fire attunes at the
  // attuneTile door.
  imbuedFire: real("imbued_fire").notNull().default(0),
  // PASSIVE LIVES REMAINDER (Nigel, 2026-12-10): founding=1
  // is a territory still building — Root (or a retrieved
  // neutral dark hex) has placed some of its 289 base
  // columns and the collection is not yet full. It takes
  // NO attunement until complete (territory law, 10:13).
  // water_level is standing lake water in hexes over the
  // crown, held only where a rim contains it; standing
  // water raises the energy pool (calculateMaxEnergy).
  founding: integer("founding").notNull().default(0),
  waterLevel: real("water_level").notNull().default(0),
  // CURSED FRONTIER RINGS (Nigel, 2026-12-15): the version
  // of the procedural relief this tile was generated with
  // (cursedFrontier.ts) — mountains, plains and river
  // valleys dealt by one noise field over the land's whole
  // column lattice and stored as this tile's column
  // offsets. 0 = never generated: old flat curse, or
  // player-shaped ground the generator must never touch.
  // A cursed tile stamped >0 KEEPS and SERVES its columns
  // (the read strikes un-stamped cursed shaping only), and
  // purifying it reveals the same relief as clean land.
  frontierRelief: integer("frontier_relief").notNull().default(0),
  /* THE WORM'S SCAR (Nigel, 2026-12-16): seed of the permanent
     disturbance a worm left eating this column's purification
     (displaced/tilted/darkened hexes); 0 = unscarred. Cleared
     only by re-purifying. */
  wormScar: real("worm_scar").notNull().default(0),
});

// COLUMN-GRAIN ATTUNEMENT (Amendments 24, 25 and 28): one
// row per shaped tiny column on the 17-across lattice.
// offset_cubes is its stored rise above the tile crown; the
// four bank lines hold Root, Tide, Air and Rock toward 10
// each. Fire has no line. No rows = born level. Only complete
// hexes may be affected; cursed rows are struck on read.
export const territoryColumnState = sqliteTable("territory_column_state", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  tileId: integer("tile_id").notNull(),
  colI: integer("col_i").notNull(),
  colJ: integer("col_j").notNull(),
  offsetCubes: integer("offset_cubes").notNull().default(0),
  bankRoot: real("bank_root").notNull().default(0),
  bankTide: real("bank_tide").notNull().default(0),
  bankSky: real("bank_sky").notNull().default(0),
  bankStone: real("bank_stone").notNull().default(0),
  // TERRAFORM MARKS (Nigel, 2026-12-10): standing Raise /
  // Mine work on this column, stored for the Awokin jobs
  // of the passive lives. NULL = unmarked. terraform_order
  // is the centre-out work rank within its drawn shape
  // (0 = the middle, worked first; Nigel, 2026-12-10
  // 14:44 — peaks and lakes form from the middle out).
  terraformMark: text("terraform_mark"),
  terraformOrder: integer("terraform_order"),
  // PASSIVE LIVES (Nigel, 2026-12-10): thickness is stored,
  // not derived from the top alone. bottom_offset is the
  // extra hexes placed UNDER this column by a hand that
  // flew underneath (+1 top requires +1 bottom, two blocks
  // carried one at a time). placer_* is the standing of
  // the last hand that placed a hex here: weaker Awokin
  // tend to leave stronger work alone.
  bottomOffset: integer("bottom_offset").notNull().default(0),
  placerPower: real("placer_power"),
  placerAwakenedId: integer("placer_awakened_id"),
  // PURIFY COLUMN BY COLUMN (Nigel, 2026-12-17).
  purified: integer("purified").notNull().default(0),
  // BUILD PALETTE (Nigel, 2026-12-18): the element a painted
  // Raise mark wants its brick to be. NULL = plain Raise.
  paletteElement: text("palette_element"),
  // PHANTOM BRICKS (Nigel, 2026-12-23): Raise layers owed.
  phantomBricks: integer("phantom_bricks").notNull().default(0),
  // CURSED RIM SPREAD (Nigel, 2026-12-24): 1 = this column
  // stands generated cursed ground at/past the generation
  // line. A partially spread territory (frontier_relief 1)
  // holds only its spread columns; the rest is not ground
  // yet and counts for nothing until the line reaches it.
  rimSpread: integer("rim_spread").notNull().default(0),
  // FINE TERRAIN HEIGHTS (Nigel, 2026-12-26): surface
  // eighths 0..7 atop the column's whole bricks, matching
  // water's level/8. 0 = born level, world unchanged.
  surfaceEighths: integer("surface_eighths").notNull().default(0),
});

// BRICK ENTITIES (Nigel, 2026-12-10 21:32): each brick an
// individual entity, dug/carried/placed as the same row.
export const brickEntities = sqliteTable("brick_entities", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  tileId: integer("tile_id"),
  colI: integer("col_i"), colJ: integer("col_j"),
  level: integer("level").notNull().default(0),
  side: text("side").notNull().default("top"),
  element: text("element").notNull().default("neutral"),
  placerPower: real("placer_power"),
  placerAwakenedId: integer("placer_awakened_id"),
  state: text("state").notNull().default("placed"),
  carrierPlacementId: integer("carrier_placement_id"),
  createdAt: integer("created_at").notNull().default(0),
  updatedAt: integer("updated_at").notNull().default(0),
});

// PASSIVE LIVES (step 4 core, Nigel 2026-12-10): one row
// per fielded Awokin living in the 3D seat — its intent,
// phase, the one hex it may be carrying, source/target
// columns and the road it is travelling (fractional axial
// + z in hexes; z<0 is under the island). Server authority:
// the client only draws this record.
export const passiveLives = sqliteTable("passive_lives", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  placementId: integer("placement_id").notNull(),
  awakenedId: integer("awakened_id").notNull(),
  intent: text("intent").notNull().default("wander"),
  phase: text("phase").notNull().default("wander"),
  carried: integer("carried").notNull().default(0),
  sourceTileId: integer("source_tile_id"),
  sourceI: integer("source_i"),
  sourceJ: integer("source_j"),
  targetTileId: integer("target_tile_id"),
  targetI: integer("target_i"),
  targetJ: integer("target_j"),
  fromQ: real("from_q").notNull().default(0),
  fromR: real("from_r").notNull().default(0),
  fromZ: real("from_z").notNull().default(0),
  toQ: real("to_q").notNull().default(0),
  toR: real("to_r").notNull().default(0),
  toZ: real("to_z").notNull().default(0),
  startedAt: integer("started_at").notNull().default(0),
  endsAt: integer("ends_at").notNull().default(0),
  note: text("note"),
  // Remainder jobs name their charge: a loot_retrievals id
  // or a dark_matter id, so the carried thing is the stored
  // row itself, never a client claim.
  jobRef: integer("job_ref"),
  carriedBrickId: integer("carried_brick_id"),
  viaQ: real("via_q"), viaR: real("via_r"), viaZ: real("via_z"),
  roadWaypoints: text("road_waypoints"),
});

// TELEKINETIC BRICK WORK (Nigel, 2026-12-14): one stored
// flight per brick moved by mind — the same brick entity,
// its source and destination columns, the waypoint road
// (underside roads out past the rim, never through the
// island) and its clock. Server authority: a flight settles
// into its destination column when its clock ends.
export const telekineticFlights = sqliteTable("telekinetic_flights", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  placementId: integer("placement_id").notNull(),
  awakenedId: integer("awakened_id").notNull(),
  // ALL WORK TELEKINETIC (Nigel, 2026-12-15): a loot flight
  // holds no brick entity and names no target column (the
  // Tender is its destination); jobRef names the
  // dark_matter / loot_retrievals row in the air.
  brickId: integer("brick_id"),
  intent: text("intent").notNull(),
  destKind: text("dest_kind").notNull(),
  seq: integer("seq").notNull().default(0),
  sourceTileId: integer("source_tile_id"),
  sourceI: integer("source_i"),
  sourceJ: integer("source_j"),
  targetTileId: integer("target_tile_id"),
  targetI: integer("target_i"),
  targetJ: integer("target_j"),
  waypoints: text("waypoints").notNull(),
  focusQ: real("focus_q"), focusR: real("focus_r"), focusZ: real("focus_z"),
  placerPower: real("placer_power"),
  startedAt: integer("started_at").notNull().default(0),
  endsAt: integer("ends_at").notNull().default(0),
  createdAt: integer("created_at").notNull().default(0),
  jobRef: integer("job_ref"),
  chunkId: text("chunk_id"), chunkMode: text("chunk_mode"),
  chunkOffsetQ: real("chunk_offset_q"), chunkOffsetR: real("chunk_offset_r"),
  chunkOffsetZ: real("chunk_offset_z"), chunkAnchor: text("chunk_anchor"),
  chunkPeelAt: integer("chunk_peel_at"),
});

// DARK MATTER (Nigel, 2026-12-10; amended 2026-12-16):
// bits fall where an enemy died, settle on that ground
// and coalesce there when close — no orbit beyond the
// furthest tile. 30 bits = ONE neutral hex (state 'hex'),
// never a full column; an Awokin retrieves it home to a
// new or incomplete founding column. from_q/from_r is the
// death spot, z_hexes the ground height there; angle/
// radius are legacy orbit columns, now unused.
export const darkMatter = sqliteTable("dark_matter", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  bits: integer("bits").notNull().default(0),
  state: text("state").notNull().default("orbit"),
  angle: real("angle").notNull().default(0),
  radius: real("radius").notNull().default(4),
  zHexes: real("z_hexes").notNull().default(6),
  fromQ: real("from_q").notNull().default(0),
  fromR: real("from_r").notNull().default(0),
  fallEndsAt: integer("fall_ends_at").notNull().default(0),
  updatedAt: integer("updated_at").notNull().default(0),
  createdAt: integer("created_at").notNull().default(0),
});

// LOOT RETRIEVAL (Nigel, 2026-12-10 10:08): loot never
// goes straight to the Tender. A fell's take lies where
// it fell (state 'waiting'); an Awokin retrieves it,
// returns to the island and tosses it to the Tender, and
// only then does it join the inventory/purse/pools.
export const lootRetrievals = sqliteTable("loot_retrievals", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  kind: text("kind").notNull(),
  itemKey: text("item_key"),
  element: text("element"),
  qty: real("qty").notNull().default(1),
  q: real("q").notNull().default(0),
  r: real("r").notNull().default(0),
  state: text("state").notNull().default("waiting"),
  createdAt: integer("created_at").notNull().default(0),
});

// Terrain stage art (Nigel, 2026-10-15): the creator's uploaded faces for
// a hex's grown stages — stage 2 (the swelling) and stage 3 (the
// flourishing). Stage 1 is the bundled art he provided with the game and
// is never stored here. Keyed (element, stage): one living face per slot;
// uploading again replaces it. Until a slot is filled, the map renders
// his provided art for every stage (see client/src/terrainArt.ts).
export const terrainArt = sqliteTable("terrain_art", {
  element: text("element", {
    enum: ["tide", "sky", "stone", "root", "neutral"],
  }).notNull(),
  stage: integer("stage").notNull(),
  imageBlobKey: text("image_blob_key").notNull(),
  mimeType: text("mime_type").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
}, (table) => [
  primaryKey({ columns: [table.element, table.stage] }),
]);

// Field placements: which Awoken stands on which tile.
// An Awoken on the field cannot return to hand except by dissipation.
export const fieldPlacements = sqliteTable("field_placements", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  // THE HOMELAND SERVES DISCORD (Nigel, 2026-10-28): owner_key
  // is the LAND a placement stands on; actor_key is the Tender
  // whose Awoken it is. At home the two are one key, as they
  // always were; in a room standing on another Tender's land
  // (or an instance land) they part — the land's field reads by
  // owner_key, a Tender's own fielded company reads by
  // actor_key. Null on rows written before this law = the
  // land's own (the boot backfills actor_key = owner_key).
  actorKey: text("actor_key"),
  awakenedId: integer("awakened_id").notNull(),
  tileId: integer("tile_id").notNull(),
  placedAt: integer("placed_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  lastMovedAt: integer("last_moved_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  // Stance: attack | defense | binding. Defense is the default — holding ground.
  stance: text("stance").notNull().default("defense"),
  // Follow the Tender (Nigel, 2026-10-19, the Table's law come
  // home): a following Awokin musters to the Tender's ring.
  follow: integer("follow").notNull().default(0),
  // Binding upkeep: last time the hourly 3-energy charge was applied.
  lastBindingChargeAt: integer("last_binding_charge_at", { mode: "timestamp_ms" }),
  // FIX THE CLOCKS (Nigel, 2026-10-28: "standing pays only for
  // the time actually stood"): each placement carries its OWN
  // settle cursors — bind_paid_at, the hour through which this
  // binder's standing interval has been paid into the aspect
  // pools, and press_paid_at, the hour through which its
  // standing on its tile has been poured by the tile press.
  // A span is reckoned from the later of placed_at and its
  // cursor to its departure or the next settle, whichever is
  // earlier — never the whole window between two reads, and
  // never lost for want of a read. Null = never settled; the
  // span then runs from placed_at.
  bindPaidAt: integer("bind_paid_at", { mode: "timestamp_ms" }),
  /* THE GRASS PASSIVE's GARDEN CLOCK (2026-11-13, under the
     2026-10-28 FIX THE CLOCKS law): the last moment the
     grass grow reckoned for THIS standing. The settle grows
     sprigs on the tile beneath only for spans this cursor
     has not yet paid — >= placed_at, moves to the read's
     moment FOR EVERY STANDING MEMBER whether or not any
     grass grows (a member reads TRUE if its cursor has not
     passed, so a span is never told twice by a second
     member's read — and a span never tells at all if the
     standing's own cursor already passed it). NULL on rows
     sown before the column lands; the store backfills it to
     the upgrade moment so no one is paid retro grass for
     time stood before the passive existed. */
  grassPaidAt: integer("grass_paid_at", { mode: "timestamp_ms" }),
  pressPaidAt: integer("press_paid_at", { mode: "timestamp_ms" }),
  hp: integer("hp"),
  // The marching layer (War-Ground, Nigel 2026-10-16): a patrol road
  // kept as data — a JSON array of tile ids — and the hour the march
  // began (raw ms). Positions are DERIVED from road + clock by every
  // viewer; no system of law reads them. Placements remain the truth.
  patrolPath: text("patrol_path"),
  patrolSince: integer("patrol_since"),
  // The MARCH (Nigel, 2026-10-16): a point-to-point order — the road
  // (JSON tile ids, origin first, destination last), the hour it
  // began and the hour it ends (raw ms). Unlike a patrol, a march
  // LANDS: when the hour passes, the placement itself settles onto
  // the destination (lazily, wherever the record is next read).
  marchPath: text("march_path"),
  marchSince: integer("march_since"),
  marchEnds: integer("march_ends"),
  // The march's errand (Station 4, Nigel 2026-10-20): a march
  // ordered "bastion" does not land as a placement — on arrival
  // the walker leaves the field and joins the bastion's staged
  // reinforcements. Null for every ordinary march.
  marchGoal: text("march_goal"),
  // FREE STANDING POINTS (Nigel, 2026-10-23 — the placement
  // build): nothing locks into position on a hex, so a
  // placement may hold the exact spot it stands on, in
  // fractional axial coordinates. Null = it stands on its
  // tile's keystone, as every figure did before this law.
  posQ: real("pos_q"),
  posR: real("pos_r"),
  // The free point a march will stand on when it lands, kept
  // apart from posQ/posR while the road is walked (a march is
  // answered where it began until it ends); settlement copies
  // it onto the standing point and clears it. Null = the
  // march lands on its destination's keystone.
  marchPosQ: real("march_pos_q"),
  marchPosR: real("march_pos_r"),
  // The patrol's stored destination point (Nigel, 2026-10-23):
  // the free point the patrol stands on at the far end of its
  // road, written when the patrol is laid — today the
  // destination hex's centre point, since patrols are still
  // ordered by hex taps, but the record's own point, read by
  // the render like every other standing point. Null = no
  // patrol, or a patrol laid before this law (its far end
  // reads as the destination's centre, as it always has).
  patrolPosQ: real("patrol_pos_q"),
  patrolPosR: real("patrol_pos_r"),
  // Curse attrition (Nigel, 2026-10-19): the watermark from
  // which this placement's withering on cursed ground is
  // reckoned at settle time. Null while it stands on pure
  // ground (or has not yet been seen standing in the curse).
  curseSince: integer("curse_since"),
  // THE REAL-TIME BATTLE (Nigel, 2026-10-23): the shield —
  // the sum of the Awokin's per-part element dice, rolled as
  // it takes the field — burns before its HP under every
  // enemy blow. Null until first reckoned (legacy standings
  // roll theirs at the first battle settle that touches them).
  shield: real("shield"),
  shieldMax: real("shield_max"),
  // Whether a stance was ever ORDERED. The only ordered
  // postures are Defend and Binding (Nigel, 2026-11-15 —
  // the attack order is struck: an Awoken's strikes are
  // automatic, by range); setStance stamps this as it
  // writes, so an ordered Defence is honoured as Defence,
  // and an unordered figure reads as plain standing.
  stanceOrdered: integer("stance_ordered").notNull().default(0),
  // The figure's own strike clock in the living battle (raw
  // ms): the next hour its cadence lets it strike or heal.
  battleNextAt: integer("battle_next_at"),
  // A Tangle's pin: the figure neither strikes nor is struck
  // out of turn until this hour passes (raw ms).
  pinnedUntil: integer("pinned_until").notNull().default(0),
});

// Wave defense: the Unraveling attacks in waves. The center is the last bastion.
export const siteColors = sqliteTable("site_colors", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const waveState = sqliteTable("wave_state", {
  ownerKey: text("owner_key").primaryKey(),
  waveNumber: integer("wave_number").notNull().default(1),
  lastWaveAt: integer("last_wave_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  wavesDefeated: integer("waves_defeated").notNull().default(0),
  // Fix list #4 (Nigel, 2026-10-13): victories impose a recovery — the next
  // wave can be faced only 12 min × 1.15^wavesDefeated after the last
  // victory. Defeats never write this; only victories do.
  lastVictoryAt: integer("last_victory_at", { mode: "timestamp_ms" }),
  // Quiet's tooth (Weather, 2026-10-15): the recovery multiplier the
  // sky stamped at the last victory — 1.5 when it was won under a
  // quiet sky, 1 otherwise. nextWaveAtFor applies it to the cooldown.
  recoveryMult: real("recovery_mult").notNull().default(1),
});

// Tender energy: server-authoritative. Admin can refill.
// A Tender's own growth (2026-10-16): EXP earned by waking,
// battling, and raising Awoken; the level it buys gates the
// Tender's arts — Heal from Lv 1 (strengthening every 3
// levels), Ward and Rune at Lv 3.
export const tenderProgress = sqliteTable("tender_progress", {
  ownerKey: text("owner_key").primaryKey(),
  totalExp: integer("total_exp").notNull().default(0),
  lifetimeWakes: integer("lifetime_wakes").notNull().default(0),
  /** THE CLASS GATE (Nigel, 2026-10-19): the Tender's chosen
   *  class — null until the Lv 3 choosing. The free
   *  second-thoughts rite is spent once; beyond it only a
   *  workshop-sent reclass token unseals the class. */
  classKey: text("class_key"),
  classFreeRiteUsed: integer("class_free_rite_used").notNull().default(0),
  reclassTokens: integer("reclass_tokens").notNull().default(0),
  classChosenAt: integer("class_chosen_at"),
  /** THE TENDER'S BODY (Nigel, 2026-10-19): the hex the Tender
   *  stands on in his homeland — the anchor his figure glides
   *  from and his followers muster around. Null until first
   *  reckoned (then the bastion rule plants him). */
  tenderTileId: integer("tender_tile_id"),
  /** THE SEQUENCED ANCHOR (2026-12-03): the sequence of the
   *  newest anchor report the road has accepted. Anchor
   *  reports carry the client's own rising sequence; one
   *  whose sequence is not newer than this is a stale
   *  arrival and never moves the stand. */
  tenderAnchorSeq: integer("tender_anchor_seq").notNull().default(0),
  /** THE RUNIC WEAPON (Nigel, 2026-10-19): chosen with the class
   *  at Lv 3 — swordshield | sword | spear | arrow. It floats at
   *  his side and lunges on its own; re-picking rides the same
   *  second-thoughts economy as the class itself. */
  weaponKey: text("weapon_key"),
  /** PHASE D — THE LIVING HOMELAND (Nigel, 2026-10-19): the
   *  Tender's homeland body, real at last — a stored HP pool
   *  (null until first settled: a whole Tender), the curse
   *  watermark his attrition is reckoned from, the blackout
   *  clock of a fall, and the fall ledger. The wanderer fields
   *  pace the Blind Fray's spawn beats. */
  hp: real("hp"),
  curseWatermark: integer("curse_watermark"),
  downUntil: integer("down_until"),
  fellCount: integer("fell_count").notNull().default(0),
  wandererAnchorAt: integer("wanderer_anchor_at"),
  wandererSettledBeats: integer("wanderer_settled_beats").notNull().default(0),
  wandererWatermark: integer("wanderer_watermark"),
  /** THE HOMELAND WEAPON REFEREE (Nigel, 2026-10-20): the
   *  cadence clock of his runic weapon's homeland hunt, and the
   *  last strike it struck there — served with the map so the
   *  client lunges only where the server struck. */
  weaponNextAt: integer("weapon_next_at"),
  weaponStrike: text("weapon_strike"),
  /** THE REAL-TIME BATTLE'S LEDGERS (Nigel, 2026-10-23): the
   *  Shadow Matter hoard the dark pays into; the banked
   *  protection (raw ms of light) and the lighthouse that
   *  spends it — lit only by the Tender's own hand on the
   *  button, its burn settled from its own watermark, and
   *  only across the hours he is present to read the map;
   *  the standing wave intensity and the weather reign it
   *  was last reset under; and the battle clock's watermark. */
  shadowMatter: real("shadow_matter").notNull().default(0),
  protectionBankMs: integer("protection_bank_ms").notNull().default(0),
  lighthouseLit: integer("lighthouse_lit").notNull().default(0),
  lighthouseSettledAt: integer("lighthouse_settled_at"),
  waveIntensity: integer("wave_intensity").notNull().default(1),
  intensityReignMark: integer("intensity_reign_mark"),
  battleWatermark: integer("battle_watermark"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

/** THE ARSENAL (Nigel, 2026-10-19): every Tender may wield any
 *  runic weapon — each is LEVELED and ATTUNED separately, and
 *  the difference between Tenders is which they power up, and
 *  with which element. tender_progress.weapon_key is only the
 *  pointer to the one in hand. Attunement depth mirrors the
 *  aspect ladder (cap IV), poured from the Tender's own pools. */
export const tenderWeapons = sqliteTable("tender_weapons", {
  ownerKey: text("owner_key").notNull(),
  weaponKey: text("weapon_key").notNull(),
  level: integer("level").notNull().default(1),
  xp: integer("xp").notNull().default(0),
  attunementElement: text("attunement_element"),
  attunementDepth: integer("attunement_depth").notNull().default(0),
  manifestNode: integer("manifest_node").notNull().default(0),
  signatureNode: integer("signature_node").notNull().default(0),
}, (t) => [primaryKey({ columns: [t.ownerKey, t.weaponKey] })]);

export const tenderResources = sqliteTable("tender_resources", {
  ownerKey: text("owner_key").primaryKey(),
  energy: integer("energy").notNull().default(5),
  // THE TERRAIN BANK (Nigel, 2026-10-19): +1 for every stage of
  // completeness a created hex reaches (+1 more when fire
  // lowers it deep). The bank is the vessel: it raises the home
  // energy cap point for point (calculateMaxEnergy), and it is
  // safe unless the territory falls — a created tile lost to
  // the curse takes its own stages' gift back, nothing nibbles.
  terrainBank: integer("terrain_bank").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  lastSeenAt: integer("last_seen_at", { mode: "timestamp_ms" })
    .$defaultFn(() => new Date()),
  // Regen watermark: the moment energy regen last accrued
  // to. Its own column (2026-12-15) because updated_at is
  // stamped by every spend — judging regen from it meant
  // active play reset the clock forever and the pool,
  // once drained, never refilled while the Tender played.
  regenAt: integer("regen_at", { mode: "timestamp_ms" }),
});

// Territory buildings: placed by Tenders on purified tiles.
export const territoryBuildings = sqliteTable("territory_buildings", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  tileId: integer("tile_id").notNull(),
  buildingType: text("building_type").notNull(),
  status: text("status").notNull().default("building"),
  placedAt: integer("placed_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  readyAt: integer("ready_at", { mode: "timestamp_ms" }),
  element: text("element"),
  builderStances: text("builder_stances"),
  lastHarvestAt: integer("last_harvest_at", { mode: "timestamp_ms" }),
  lastUpkeepAt: integer("last_upkeep_at", { mode: "timestamp_ms" }),
  // The Attunement Shrine's calling (Nigel, 2026-10-14): "blessing"
  // (doubling nearby binders, its first nature) or "attune" — turned to
  // the LAND, pouring its congregation's dominant element into its hex
  // and the six around it, one hex about every five hours, while the
  // blessing sleeps. attuneAnchorAt starts the current five-hour step.
  mode: text("mode").notNull().default("blessing"),
  attuneAnchorAt: integer("attune_anchor_at", { mode: "timestamp_ms" }),
  // Hall of Champions: level (rooms), upgrade reservoir, upgrade timer.
  level: integer("level").notNull().default(1),
  fundJson: text("fund_json"),
  upgradeReadyAt: integer("upgrade_ready_at", { mode: "timestamp_ms" }),
  // The Dream Shroom's wedge (Nigel, 2026-10-18): the crop lives in
  // its own layer beside the building seats — six flat-edged wedge
  // plots to a hex, one shroom each (0..5). Null for every other
  // building, and for shroom rows planted before the wedges were law
  // (the boot migration in store.ts seats those by age).
  wedge: integer("wedge"),
});

// THE HEX BUILDING SYSTEM (Nigel, 2026-10-25): pieces of the
// construction on the homeland. footprint is the piece's own
// polygon in MAP coordinates (axial — JSON [[q, r], …]); verts
// is the construction record it was derived from (the piece's
// vertices in the plate plane — JSON [[x, y], …]); piece_key is
// the piece's identity (kind + sorted vertex keys).
export const buildPieces = sqliteTable("build_pieces", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  kind: text("kind").notNull(),
  pieceKey: text("piece_key").notNull(),
  verts: text("verts").notNull(),
  footprint: text("footprint").notNull(),
  createdAt: integer("created_at").notNull(),
  // THE STONE CAST (2026-10-28): a piece is raised, not placed.
  // hp — every piece stands at 100 and falls at 0. state —
  // 'rising' | 'standing' | 'cemented' | 'settling'. frac — how
  // far out of the ground the piece stands (0..1; standing work
  // is 1). leadId — the Awoken whose ability tab began the rise.
  // riseUpdatedAt — the lazy settle's clock (ms). energyBank —
  // fractional builder-minutes of energy accrued toward the
  // next whole point the purse must pay.
  hp: real("hp").notNull().default(100),
  state: text("state").notNull().default("standing"),
  frac: real("frac").notNull().default(1),
  leadId: integer("lead_id"),
  riseUpdatedAt: integer("rise_updated_at").notNull().default(0),
  energyBank: real("energy_bank").notNull().default(0),
});

// THE MOON SHROOM (Nigel, 2026-11-10): a channelled growth on
// the land — one shroom to a tile. ownerKey is the LAND's key
// (the ground it stands on, as the build pieces are kept).
// variant — which of Nigel's three artworks sprouted (1..3),
// rolled once at the sprouting and never re-rolled. growth —
// how far out of the ground the shroom stands (0..1; 1 is its
// full height, twice a bastion's). invested — the energy the
// channels have truly paid into it, whole points.
export const moonShrooms = sqliteTable("moon_shrooms", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  tileId: integer("tile_id").notNull(),
  variant: integer("variant").notNull().default(1),
  growth: real("growth").notNull().default(0),
  invested: real("invested").notNull().default(0),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull().default(0),
});

// THE RUNE (Nigel, 2026-11-10): a channelled raising on the
// land — one Rune to a tile. ownerKey is the LAND's key (the
// ground it stands on, as the build pieces are kept).
// raiserKey — the Tender who began the raising and paid its
// 400 Shadow Matter. progress — how far out of the ground
// the monolith stands (0..1; 1 is its full height, 2/3 a
// bastion's, and the point its blessing wakes). invested —
// the energy the channels have truly paid into it, whole
// points.
export const runes = sqliteTable("runes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  tileId: integer("tile_id").notNull(),
  raiserKey: text("raiser_key").notNull(),
  progress: real("progress").notNull().default(0),
  invested: real("invested").notNull().default(0),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull().default(0),
});

// ONE AWOKEN'S CHANNEL on a Moon Shroom. awakenedId — the
// channelling Awoken (fielded on the land); purseKey — the
// Tender whose purse the channel draws from (the channeller's
// own Tender; at home, the land's). settledAt — the channel's
// own lazy-settle clock (ms). bank — fractional energy accrued
// toward the next whole second the purse must pay.
export const moonShroomChannels = sqliteTable("moon_shroom_channels", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  shroomId: integer("shroom_id").notNull(),
  awakenedId: integer("awakened_id").notNull(),
  purseKey: text("purse_key").notNull(),
  startedAt: integer("started_at").notNull(),
  settledAt: integer("settled_at").notNull().default(0),
  bank: real("bank").notNull().default(0),
});
// ONE AWOKEN'S CHANNEL on a Rune. awakenedId — the
// channelling Awoken (fielded on the land); purseKey — the
// Tender whose purse the channel draws from (the
// channeller's own Tender; at home, the land's). settledAt —
// the channel's own lazy-settle clock (ms). bank —
// fractional energy accrued toward the next whole second
// the purse must pay.
export const runeChannels = sqliteTable("rune_channels", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  runeId: integer("rune_id").notNull(),
  awakenedId: integer("awakened_id").notNull(),
  purseKey: text("purse_key").notNull(),
  startedAt: integer("started_at").notNull(),
  settledAt: integer("settled_at").notNull().default(0),
  bank: real("bank").notNull().default(0),
});

// THE SHRUB (Nigel, 2026-11-10): a channelled plant standing
// on the land — one shrub to a tile. ownerKey is the LAND's
// key (the ground it stands on, as the build pieces are
// kept). growth — how far out of the ground it stands (0..1;
// 1 is full-grown, a third of a Tender's height). hp — its
// health (15 at full measure; the curse's wilt and the
// watering's regen are fractional, so the column is REAL).
// waterBank — the harm a Tide hand's watering strikes have
// poured into it, toward its next bramble node (the motes'
// own meter). wateredUntil — the moment its present
// watering runs to (ms). nodes — its bramble nodes, the
// defence works' own node shape, kept as JSON. settledAt —
// the shrub's own lazy-settle clock for the wilt and the
// regen (ms).
export const shrubs = sqliteTable("shrubs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  tileId: integer("tile_id").notNull(),
  growth: real("growth").notNull().default(0),
  hp: real("hp").notNull().default(15),
  waterBank: real("water_bank").notNull().default(0),
  wateredUntil: integer("watered_until").notNull().default(0),
  nodes: text("nodes").notNull().default("[]"),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull().default(0),
  settledAt: integer("settled_at").notNull().default(0),
});

// ONE AWOKEN'S CHANNEL on a Shrub. awakenedId — the
// channelling Awoken (fielded on the land, standing within
// two tiles of the shrub's ground); purseKey — the Tender
// whose purse the channel draws from (the channeller's own
// Tender; at home, the land's). settledAt — the channel's
// own lazy-settle clock (ms). bank — fractional energy
// accrued toward the next whole second the purse must pay.
export const shrubChannels = sqliteTable("shrub_channels", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  shrubId: integer("shrub_id").notNull(),
  awakenedId: integer("awakened_id").notNull(),
  purseKey: text("purse_key").notNull(),
  startedAt: integer("started_at").notNull(),
  settledAt: integer("settled_at").notNull().default(0),
  bank: real("bank").notNull().default(0),
});

// PURIFY (Nigel, 2026-11-15): ONE AWOKEN'S PURIFY ORDER on a
// cursed tile — the sustained wearing-down that replaced the
// strike against cursed ground. ownerKey is the LAND's key
// (the ground the tile stands on). tileId — the cursed tile
// being purified. awakenedId — the purifying Awoken (fielded
// on the land; one purify to an Awoken — a new order replaces
// it). purseKey — the Tender who gave the order (the
// purifier's own Tender; at home, the land's): presence is
// read off it, for the drain runs only while that Tender is
// online. settledAt — the order's own lazy-settle clock (ms).
// bank — accrued present seconds not yet converted into the
// tile's drain (kept whole at each settle; the fraction lives
// on the tile, as curse_drain).
export const purifies = sqliteTable("purifies", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  tileId: integer("tile_id").notNull(),
  awakenedId: integer("awakened_id").notNull(),
  purseKey: text("purse_key").notNull(),
  startedAt: integer("started_at").notNull(),
  settledAt: integer("settled_at").notNull().default(0),
  bank: real("bank").notNull().default(0),
});

// THE PERSONALITY SYSTEM (Nigel, 2026-11-17): one life
// record per Awokin — the foundation every passive stands
// on. Its first content is the PROFILE: the element sums
// read off the sum of the Awokin's parts (elementSumsOf,
// the standing way parts are summed everywhere), with the
// gates those sums open, kept as JSON so later passives
// (Brick mending, the Moonshroom contest) read the same
// record. The profile is READ from what the Awokin already
// is — never assigned, never picked from a menu — and it is
// never served to any surface: a personality is only ever
// what an Awokin does. grassTileId — the Grass programme's
// claim: the tile this Awokin is tending toward the stage
// mark (it stands on it, or its programme march runs to
// it). Null = no claim. Written and read by the programme's
// settle alone.
export const awokinLifeRecords = sqliteTable("awokin_life_records", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  awakenedId: integer("awakened_id").notNull(),
  profileJson: text("profile_json").notNull().default("{}"),
  grassTileId: integer("grass_tile_id"),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull().default(0),
});

// THE GRASS PROGRAMME's stage state, one row per land: the
// MARK every purified tile is being tended toward — whole
// sprigs, 10 at the first stage, rising by 10 whenever
// every eligible tile stands at or above it (10 → 20 →
// 30 …). Persisted so the stage survives every restart and
// read; written by the programme's settle alone.
// THE SPRIGS FILL (2026-11-30): the ladder tops out at 60,
// the full stand (SPRIG_CAP in actions.ts).
export const grassProgrammeState = sqliteTable("grass_programme_state", {
  ownerKey: text("owner_key").primaryKey(),
  mark: integer("mark").notNull().default(10),
  updatedAt: integer("updated_at").notNull().default(0),
});

// THE AWAY-CHANGE (Dark Builds, Nigel, 2026-11-20): the
// settle's own presence watermark, one row per land — the
// last presence stamp the away-settle observed. A jump
// longer than the house presence gap between this stamp
// and the Tender's standing last-seen stamp is an absence,
// resolved once, in full, at the return. Written and read
// by the away-settle alone (see settleAwayChange in
// actions.ts for the law and the readings).
export const awayChangeState = sqliteTable("away_change_state", {
  ownerKey: text("owner_key").primaryKey(),
  seenAt: integer("seen_at").notNull().default(0),
  updatedAt: integer("updated_at").notNull().default(0),
});

// THE ROOT (Dark Builds, Nigel, 2026-11-20): the dark's
// building, raised by the away-settle on a deep cursed
// tile after a long absence — at most one standing per
// land in this build. It does not move; while it stands
// it summons dark ones down its tendril. summonAnchorAt /
// growthAnchorAt are the online-creep watermarks: settled
// summon and growth beats are reckoned from them while
// the Tender is present, and an absence pass pays its own
// beats in bulk and resets both anchors to the return.
export const darkRoots = sqliteTable("dark_roots", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  tileId: integer("tile_id").notNull(),
  hp: integer("hp").notNull(),
  maxHp: integer("max_hp").notNull(),
  summonAnchorAt: integer("summon_anchor_at").notNull().default(0),
  growthAnchorAt: integer("growth_anchor_at").notNull().default(0),
  createdAt: integer("created_at").notNull(),
});

// TENDRILS (Dark Builds, Nigel, 2026-11-20): the Root's
// growth, one row per tendril tile, ord counting outward
// from the Root (1 = the tile beside the Root). A tendril
// tile stands on cursed ground only and never enters
// purified ground. witherAt is set when the chain is cut
// beyond this tile (or its Root falls): at witherAt the
// tile dies and pays its take where it fell.
export const darkTendrils = sqliteTable("dark_tendrils", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  rootId: integer("root_id").notNull(),
  tileId: integer("tile_id").notNull(),
  ord: integer("ord").notNull(),
  hp: integer("hp").notNull(),
  maxHp: integer("max_hp").notNull(),
  witherAt: integer("wither_at"),
  createdAt: integer("created_at").notNull(),
});

// THE WARDING (Dark Builds, Build 2, Nigel, 2026-11-20):
// the tender-held working's standing state, one row per
// LAND. raised is 1 while the warding stands; settledAt is
// the drain's watermark (the settle reckons whole seconds
// from it, capped, as the house's settles do); drainFrac
// carries the sub-unit remainder of a halved drain (the
// Grand Curse Veil) so no fraction is ever lost or rounded
// into existence.
export const wardingState = sqliteTable("warding_state", {
  ownerKey: text("owner_key").primaryKey(),
  raised: integer("raised").notNull().default(0),
  settledAt: integer("settled_at").notNull().default(0),
  drainFrac: real("drain_frac").notNull().default(0),
});

// THE CURSE VEIL's standing (Dark Builds, Build 2): the
// ACTOR's own timed buff, one row per tender — level 1
// (Lesser: curse harm halved), 2 (Strong: no curse harm),
// 3 (Grand: no curse harm, and the warding drains at half
// rate), standing until `until` (epoch ms).
export const veilState = sqliteTable("veil_state", {
  ownerKey: text("owner_key").primaryKey(),
  level: integer("level").notNull().default(0),
  until: integer("until").notNull().default(0),
});

// KEPT ROADS (Dark Builds, Build 2): one row per kept tile
// of a LAND — a cursed tile crossed under the warding, kept
// harmless and free to cross for any tender until keptUntil
// (epoch ms). A row whose tile is stood on by an Awoken is
// refreshed by the road-keeper's standing itself.
export const keptTiles = sqliteTable("kept_tiles", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  tileId: integer("tile_id").notNull(),
  keptUntil: integer("kept_until").notNull(),
});

// BRIGHT DRAUGHTS standing in the world (Dark Builds,
// Build 2): one row per lit tile of a LAND — level is the
// standing lighting reckoning's own (1 FAINT, 2 FIGHTING);
// neighboursFaint marks the Grand's spill (FAINT on the six
// neighbouring hexes); the light stands until `until`.
export const brightDraughts = sqliteTable("bright_draughts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  tileId: integer("tile_id").notNull(),
  level: integer("level").notNull(),
  neighboursFaint: integer("neighbours_faint").notNull().default(0),
  until: integer("until").notNull(),
});

// DEPTH PRESSURE (Dark Builds, Build 2): the pressure
// cradle's own beat anchor, one row per land — the standing
// wanderer cradle's anchor lives on tender_progress and is
// not shared; this one settles only while a party stands in
// cursed ground, and holds (never banks) while none does.
export const depthPressureState = sqliteTable("depth_pressure_state", {
  ownerKey: text("owner_key").primaryKey(),
  anchorAt: integer("anchor_at").notNull().default(0),
  settledBeats: integer("settled_beats").notNull().default(0),
});

// Hall of Champions residents: one Awoken per room, freely swappable.
export const hallResidents = sqliteTable("hall_residents", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  roomIndex: integer("room_index").notNull(),
  awakenedId: integer("awakened_id").notNull(),
  housedAt: integer("housed_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// UI Workspace: editable sprites and config for enemies, buildings, timers.
export const uiSprites = sqliteTable("ui_sprites", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  category: text("category").notNull(),
  name: text("name").notNull(),
  blobKey: text("blob_key").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const uiConfig = sqliteTable("ui_config", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// THE TABLE (Discord Activity): a Tender's own keeping at the Table —
// personal notes and their typed inventory, keyed by who they are
// ("discord:<id>" once binding lands; "dev:<name>" at the doorway test).
// Private by construction: only ever sent to the player it belongs to.
export const tableProfiles = sqliteTable("table_profiles", {
  playerKey: text("player_key").primaryKey(),
  displayName: text("display_name").notNull(),
  notes: text("notes").notNull().default(""),
  inventory: text("inventory").notNull().default("[]"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// THE TABLE'S BINDING (2026-10-16, Nigel's word): a Discord name tied
// to a Tender, so the Table can deal that Tender's REAL deck — their
// own Awoken with their true card faces — instead of the P0 stand-in
// hand. One Discord identity binds one Tender at a time — and, since
// the FLOP fix (2026-10-26), one Tender binds one Discord identity:
// tender_id carries a UNIQUE index (store.ts lays it after clearing
// any doubled rows the old check-then-insert race let through).
export const tableBindings = sqliteTable("table_bindings", {
  discordId: text("discord_id").primaryKey(),
  tenderId: integer("tender_id").notNull().unique(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// One-time binding codes, minted in the game by a signed-in Tender
// (getTableBindCode) and spent at the Table (POST /api/table/bind).
// Fifteen minutes to live, one spend, then faded.
export const tableBindCodes = sqliteTable("table_bind_codes", {
  code: text("code").primaryKey(),
  tenderId: integer("tender_id").notNull(),
  expiresAt: integer("expires_at").notNull(),
  usedAt: integer("used_at"),
});

// THE MONSTERS COMPENDIUM (the game's living copy of the Atelier's roll,
// seeded from the Compendium app's entries at first read, 2026-10-16):
// every enemy the heroes may face, kept by class. Sprites are NOT stored
// here — an entry's slotKey points at the ui_sprites machinery (category
// "table" for the newer faces; the canon four resolve through getEnemyArt),
// so art uploaded anywhere in the workshop shows on the entry.
export const compendiumEntries = sqliteTable("compendium_entries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  className: text("class_name").notNull(),
  name: text("name").notNull(),
  status: text("status", { enum: ["Canon", "Named", "Confirmed", "Dreamed"] }).notNull().default("Dreamed"),
  power: integer("power"),
  hp: integer("hp"),
  story: text("story").notNull().default(""),
  typeNote: text("type_note"),
  layers: text("layers"),
  motion: text("motion"),
  slotKey: text("slot_key"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

// Battle tracks: rotating 8-bit music for battlegrounds.
export const battleTracks = sqliteTable("battle_tracks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  trackData: text("track_data").notNull(),
  enabled: integer("enabled").notNull().default(1),
  pages: text("pages").notNull().default('["territory"]'),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Tender feedback: bug reports, questions, suggestions. Two-way —
// Nigel replies from the workshop; tenders see replies on their screen.
export const feedbackMessages = sqliteTable("feedback_messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  tenderName: text("tender_name"),
  category: text("category", { enum: ["bug", "question", "suggestion"] }).notNull(),
  body: text("body").notNull(),
  pinned: integer("pinned").notNull().default(0),
  reply: text("reply"),
  repliedAt: integer("replied_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});
