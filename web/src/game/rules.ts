// Gameplay-mode rules — the serializable, deterministic switchboard for the
// game's selectable variants.
//
// Each rule flag toggles one self-contained rule delta in the engine (a clean
// seam, never scattered). The resolved rules are BAKED INTO GameState at
// createGame, so the same state object stays deterministic and serializable
// (it crosses the WebSocket boundary by design) and the sim harness can run any
// mode by passing `rules`. There is NO mutable module-level config — read the
// rules off `state.rules`, never a global.
//
// To add the NEXT mode: add one flag here (+ DEFAULT_RULES entry), branch on
// `state.rules.<flag>` at ONE engine seam, and add one settings toggle row.

export interface GameRules {
  /**
   * IGNITION START: every player is dealt at least one Ignition, so nobody sits
   * at the line waiting to draw one (the classic game's slowest, feel-bad start).
   * A hand without one swaps a random card for an Ignition from the shuffled
   * deck, so hand size and deck composition are unchanged. Optional: omitted =
   * off in the engine baseline; the app turns it on by default (settings.ts).
   */
  startIgnition?: boolean

  /**
   * SCRY draw: a deck draw reveals the top SCRY_REVEAL cards (2 by default, or 3
   * via the Settings dial — see `scryReveal`) and the player PICKS one; the
   * unpicked cards go to the BOTTOM of the deck. Pure agency lever — it changes
   * only how easily you reach cards, not deck composition. Deck ≤ 1 falls back to
   * a blind draw.
   */
  scry: boolean

  /**
   * How many top-of-deck cards a scry draw reveals to the leader — the agency
   * dial for scry mode. 2 = a tighter, faster peek; 3 = the wider, original
   * spread. Optional so it round-trips through persisted settings and the sim
   * harness; omitted → SCRY_REVEAL (2). Only meaningful when `scry` is on.
   */
  scryReveal?: number

  /**
   * CATCH-UP VALVE (rubber band): the TRAILING player gets a small, legible
   * edge so blowouts stay live and the underdog keeps agency. When a player's
   * distance deficit exceeds CATCHUP_DEFICIT at the start of their deck draw,
   * that single draw becomes a mini-scry — reveal the top CATCHUP_REVEAL cards,
   * PICK one, the rest go to the bottom. It's a BETTER-SELECTION edge (not free
   * cards, not free mileage), so it softens the loss without erasing skill or
   * changing deck composition. Localized at the exact same draw seam as scry.
   *
   * When `scry` is ALSO on the leader already scrys every draw, so the valve
   * instead bumps the trailing player's reveal to CATCHUP_REVEAL_BOOST (a wider
   * peek than the leader's base) — keeping the underdog's edge meaningful even in
   * scry mode.
   */
  catchUp: boolean

  /** Catch-up tuning override (light-years deficit to open the valve). Optional so
   * the metrics harness can SWEEP it; omitted → CATCHUP_DEFICIT default. */
  catchUpDeficit?: number
  /** Catch-up tuning override (trailing-player peek width, classic mode). Optional
   * so the harness can sweep it; omitted → CATCHUP_REVEAL default. */
  catchUpReveal?: number

  /**
   * MOMENTUM meter: each clean distance play BANKS +1 charge (per player, capped
   * at MOMENTUM_CAP). When the meter is full and you hold a playable distance
   * card, a `burst` move unlocks a BREAKAWAY — one bonus distance play this turn
   * (a free double-jump) — then the meter resets to 0. Manufactures the swing the
   * base game lacks and rewards pressing a lead. Pure additive lever: it changes
   * only how OFTEN a roller gets to move, never deck composition.
   */
  momentum: boolean

  /**
   * SELF-HEALING HAZARDS: every BLOCKING hazard (collision/fuel/engine/stop — NOT
   * the Tractor-Beam speed limit) carries a hidden age that ticks at the start of
   * each of the VICTIM's turns. After SELF_HEAL_N of the victim's turns under it
   * the block recovers on its own — the card sweeps to the discard pile and the
   * lane opens — so you are never PERMANENTLY stuck on a lane. The real remedy
   * still clears it INSTANTLY (this turn, vs waiting up to 3 turns), so remedies
   * still matter; coup-fourré / immunity interactions are unchanged. Card
   * conservation is preserved (healed hazards → discard). Fixes the "stuck with
   * no agency" arc problem without changing deck composition.
   */
  selfHeal: boolean

  /**
   * PRECISION APPROACH (exact finish): you must land on EXACTLY WIN_DISTANCE to
   * win — no overshoot. A distance card that would carry you PAST the line is
   * simply not a legal play, so the endgame becomes the Mille Bornes endgame:
   * you hoard the short hops (25/50/75) that let you touch down cleanly, and a
   * hand of nothing but 100s a hundred light-years out is a real problem.
   *
   * Safeties are the one exception, because a safety is never merely mileage —
   * it is also your permanent immunity and it sweeps the hazard off your lane, so
   * it must ALWAYS stay playable. Its bonus mileage is therefore CLAMPED to the
   * finish line rather than made illegal: reveal a safety at 950 and you land on
   * exactly 1000 and win. (Moot when `ledgerScoring` is also on — there the bonus
   * never touches the track at all.)
   *
   * If nobody can land exactly before the deck is spent, the round ends the way
   * it always has: `finishByDistance` awards it to whoever got furthest.
   */
  exactFinish: boolean

  /**
   * NAVIGATOR'S LEDGER (Mille Bornes scoring): the light-year track counts ONLY
   * the distance you actually flew. Revealing a safety and pulling off a
   * Slingshot no longer shove you up the track — they are banked as POINTS in the
   * end-of-round accounting instead (see `scoreRound`), alongside the classic
   * Mille Bornes end-of-hand bonuses: trip completed, safe trip, delayed action,
   * shutout.
   *
   * This is the mode that makes a safety feel like a Mille Bornes safety. In the
   * base game a safety is 100 free light-years, so you cash it the moment you are
   * idle; here it wins you no ground at all, so the only reason to reveal one
   * early is to unblock — and holding it for the Slingshot doubles its worth.
   *
   * Independent of `exactFinish`: either alone, or both together for the full
   * Mille Bornes feel.
   */
  ledgerScoring: boolean
  /**
   * DRAW TWO, PLAY TWO (a house rule from family playtesting): every turn you
   * draw TWO cards, in any mix (deck then deck, discard then the card that was
   * under it, or one of each, in either order), then take TWO actions, each a
   * play or a discard. The board updates between them, so you can fire Ignition
   * or fix a hazard and then fly. No undo: a card drawn is drawn, and the card
   * under the discard is only revealed once you take the top one.
   *
   * A Slingshot on your FIRST action resolves in full (the defender reveals,
   * banks the bonus and draws their replacement), then you take your second
   * action. On your second action it ends your turn as usual.
   */
  drawTwo: boolean
}

/** Classic Mille Bornes — every mode flag off. The regression-critical baseline. */
export const DEFAULT_RULES: GameRules = {
  scry: false,
  catchUp: false,
  momentum: false,
  selfHeal: false,
  exactFinish: false,
  ledgerScoring: false,
  drawTwo: false,
}

/** How many top-of-deck cards a scry draw reveals by default. 2 = the tighter,
 * faster peek (the default); players can dial it up to 3 in Settings. */
export const SCRY_REVEAL = 2

// ---- Catch-up Valve tuning (swept in scripts/sim-metrics.ts --sweep) ----
/** Default distance deficit (light-years) a player must be behind by for the valve
 * to open on their draw. ~one big jump behind. This is the SWEPT knee (see
 * sim-metrics --sweep): at d=200/reveal=2 the mirror comeback rate jumps from
 * 27.8%→41.6% while the strong-vs-weak skill winrate holds at 79.5% (baseline
 * 79.0%) — i.e. it softens blowouts WITHOUT eroding skill. */
export const CATCHUP_DEFICIT = 200
/** Default top-of-deck cards the trailing player reveals (classic mode). */
export const CATCHUP_REVEAL = 2
/** When scry is also on, the trailing player's reveal widens to this. */
export const CATCHUP_REVEAL_BOOST = 4

/** Charges the momentum meter banks before a BREAKAWAY burst unlocks. */
export const MOMENTUM_CAP = 3

/** SELF-HEALING HAZARDS: how many of the victim's own turns a blocking hazard sits
 * before it recovers on its own. N=4 means the block costs you 3 of your turns
 * (countdown 3→2→1) and frees on the 4th turn-start. Tuned in the prototype sweep:
 * lower neuters the hazard, higher barely beats the baseline; N=4 is the knee
 * (~33% fewer dead turns) while a block still has real teeth. */
export const SELF_HEAL_N = 4

/** Resolve a partial rules override against the classic defaults. */
export function resolveRules(partial?: Partial<GameRules>): GameRules {
  return { ...DEFAULT_RULES, ...partial }
}
