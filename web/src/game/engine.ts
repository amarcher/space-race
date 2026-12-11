// Pure, serializable game engine for Space Race.
// No React, no DOM — just GameState + legalMoves + applyMove + scoring.
// Designed so the exact same state object can later cross a WebSocket.

import {
  CARD_DEFS,
  HAND_SIZE,
  LANES,
  MAX_200_PER_PLAYER,
  SAFETY_COUNT,
  SAFETY_MILEAGE,
  SCORE_ALL_SAFETIES,
  SCORE_DELAYED_ACTION,
  SCORE_SAFE_TRIP,
  SCORE_SAFETY,
  SCORE_SHUTOUT,
  SCORE_SLINGSHOT,
  SCORE_TRIP_COMPLETED,
  SLINGSHOT_MILEAGE,
  WIN_DISTANCE,
  buildDeck,
  defOf,
  type CardDef,
  type CardInstance,
  type Lane,
} from './cards'
import { mulberry32, shuffle } from './rng'
import {
  resolveRules,
  SCRY_REVEAL,
  CATCHUP_DEFICIT,
  CATCHUP_REVEAL,
  CATCHUP_REVEAL_BOOST,
  MOMENTUM_CAP,
  SELF_HEAL_N,
  type GameRules,
} from './rules'

export interface PlayerState {
  seat: number
  name: string
  isAI: boolean
  hand: CardInstance[]
  distance: number
  distancePile: CardInstance[]
  started: boolean // has fired Ignition at least once (green light)
  /** per-lane stacks of played hazards/remedies/ignition — kept in front of the
   * player (cards stay in play). A remedy lands on top of the hazard it fixes. */
  battle: Record<Lane, CardInstance[]>
  safeties: string[] // revealed safety kinds (permanent immunity)
  /** safety kinds won via a Slingshot (⊆ safeties) — rendered SIDEWAYS on the
   *  board to mark the reversal, per Mille Bornes coup-fourré tradition. */
  coupSafeties: string[]
  coupFourres: number
  count200: number
  /** every light-year gained, in order: each distance card, plus each safety /
   *  Slingshot bonus paid onto the track. Drives the race track's hops. Optional
   *  so a state from an older client (TV relay, debug setups) still renders. */
  trail?: TrailHop[]
}

export interface TrailHop {
  /** light-years this hop added */
  v: number
  /** the card that earned it: a distance card, or the safety revealed */
  kind: string
  /** a safety / Slingshot bonus rather than a distance card */
  bonus?: boolean
}

const emptyBattle = (): Record<Lane, CardInstance[]> =>
  Object.fromEntries(LANES.map((l) => [l, []])) as unknown as Record<Lane, CardInstance[]>

export type Phase = 'draw' | 'scry' | 'play' | 'roundOver'

export type LogKind = 'hazard' | 'remedy' | 'safety' | 'distance' | 'coup' | 'win' | 'info'

/** What physically happened to a row's card, where its LogKind can't say it on
 * its own: the same remedy card can be PLAYED or DISCARDED, and a hazard can
 * leave a lane because someone fixed it or because it healed itself. 'play' is
 * the default and stays implicit. */
export type LogAct = 'discard' | 'take' | 'heal'

/** One line of history. The log renders CARD ART rather than prose, so an entry
 * names the cards it is about — `text` survives as the accessible/tooltip
 * description, not as the thing the player is expected to read. */
export interface LogEntry {
  id: number
  seat: number
  text: string
  kind: LogKind
  /** the card the row is ABOUT: played, revealed, discarded or taken. */
  card?: string
  /** cards this row acts UPON and takes off the board — the hazard a remedy
   * clears, the hazard a Slingshot dodges, the hazards a safety sweeps. */
  against?: string[]
  act?: LogAct
  /** `card`'s identity is PRIVATE TO `seat` — it came off the deck and went
   * straight into a hand, so no opponent ever saw its face. The entry still
   * records the truth (this is the game state, and the AI reasons over it), but
   * the log MUST NOT show it to anyone but `seat`. See LogRow, which conceals
   * the art, the preview and the text alike. Contrast a take off the DISCARD:
   * that card was face-up on the table, so it is public and not flagged. */
  hidden?: true
}

export interface SlingshotEvent {
  id: number
  seat: number // the defender who pulled off the Slingshot
  attacker: number
  hazardKind: string
  safetyKind: string
}

/** SELF-HEALING HAZARDS mode: emitted the moment a blocking hazard recovers on its
 * own (the paralysis timer ran out), so the UI can play the "lane opened" release
 * burst. Serializable; null whenever nothing healed this transition. */
export interface SelfHealEvent {
  id: number
  seat: number // the player whose lane just recovered
  hazardKind: string
}

export interface GameState {
  deck: CardInstance[]
  discard: CardInstance[]
  players: PlayerState[]
  turn: number
  phase: Phase
  winner: number | null
  log: LogEntry[]
  logSeq: number
  /** set the moment a Slingshot resolves, so the UI can play the hero animation */
  lastSlingshot: SlingshotEvent | null
  /** the selected gameplay-mode rules, baked in at createGame so the state stays
   * deterministic + serializable. ALL rule-dependent logic reads this — never a
   * global. Classic = DEFAULT_RULES (every flag off). */
  rules: GameRules
  /** SCRY mode: the top-of-deck cards revealed for the current player to pick one
   * of. Non-null only while `phase === 'scry'`. The mover is `state.turn`. */
  scry: CardInstance[] | null
  /** CATCH-UP VALVE: set for one scry episode whenever the trailing player's
   * deficit opened the valve on this draw (vs a normal scry-mode peek). Drives
   * the word-free UI telegraph; cleared when the pick resolves. */
  catchUpScry: boolean
  /** MOMENTUM mode: each player's banked charge [seat0, seat1], 0..MOMENTUM_CAP.
   * A clean distance play banks +1; a `burst` spends a full meter. Always present
   * + serializable; stays at [0,0] in modes where momentum is off. */
  momentum: [number, number]
  /** MOMENTUM mode: the seat currently owed ONE bonus distance play (a BREAKAWAY,
   * just spent via `burst`). While set, that seat's next distance play does NOT
   * end the turn — it clears this flag instead, granting the free double-jump.
   * Null whenever no breakaway is pending. */
  breakaway: number | null
  /** DRAW TWO, PLAY TWO: draws / actions the mover has left this turn. Every other
   *  mode runs 1 and 1. Optional so a state from an older client still plays. */
  drawsLeft?: number
  actionsLeft?: number
  /** SELF-HEALING HAZARDS mode: set the instant a blocking hazard recovers on its
   * own as control passes to its victim, so the UI can fire the release burst.
   * Always present + serializable; stays null in modes where selfHeal is off. */
  lastHeal: SelfHealEvent | null
}

export type Move =
  | { type: 'draw'; source?: 'deck' | 'discard' }
  | { type: 'pick'; uid: string } // SCRY: take one of the revealed top-of-deck cards
  | { type: 'play'; uid: string; targetSeat?: number }
  | { type: 'burst' } // MOMENTUM: spend a full meter for a BREAKAWAY (a bonus distance play)
  | { type: 'discard'; uid: string }
  | { type: 'pass' }

const other = (seat: number): number => (seat === 0 ? 1 : 0)

const topOf = (pile: CardInstance[]): CardInstance | undefined => pile[pile.length - 1]

// The restraint lane (Tractor Beam) is a *speed limit*, not a full stop: it caps
// you to short hops and can sit on top of a separate blocking hazard.
const BLOCKING_LANES: Lane[] = ['collision', 'fuel', 'engine', 'stop']
const SPEED_LANE: Lane = 'restraint'
export const SPEED_LIMIT_VALUE = 50

export const isImmune = (p: PlayerState, hazardKind: string): boolean => {
  const haz = CARD_DEFS[hazardKind]
  return (haz.protectedBy ?? []).some((s) => p.safeties.includes(s))
}

/** A safety that covers the Stop lane (Black Hole) also acts as a green light. */
const grantsGreenLight = (def: CardDef): boolean =>
  def.type === 'safety' && (def.immuneTo ?? []).includes('black-hole')

/** The active (un-remedied, un-immune) hazard kind on a lane, or null. */
const topHazardOfLane = (p: PlayerState, lane: Lane): string | null => {
  const top = topOf(p.battle[lane])
  if (top) {
    const def = defOf(top)
    if (def.type === 'hazard' && !isImmune(p, def.kind)) return def.kind
  }
  return null
}

/** The hazard currently *blocking* this player (collision/fuel/engine/stop), or null. */
export const activeHazard = (p: PlayerState): string | null => {
  for (const lane of BLOCKING_LANES) {
    const h = topHazardOfLane(p, lane)
    if (h) return h
  }
  return null
}

/** Every un-remedied, un-immune hazard kind currently on this player — across all
 * five lanes, so this includes the Tractor Beam speed limit as well as the four
 * blocking hazards. Drives the AI's "which remedy do I actually need?" choices. */
export const hazardsOn = (p: PlayerState): string[] => {
  const out: string[] = []
  for (const lane of LANES) {
    const h = topHazardOfLane(p, lane)
    if (h) out.push(h)
  }
  return out
}

/** Whether a Tractor Beam is throttling this player (distances capped at 50). */
export const speedLimited = (p: PlayerState): boolean => topHazardOfLane(p, SPEED_LANE) !== null

// ---- Self-healing hazards mode -------------------------------------------
// A blocking hazard recovers itself after the victim has sat under it for N of
// their own turns. The speed-limit (Tractor Beam) is deliberately EXCLUDED — it
// isn't a full stop, so you always retain agency on that lane. The real remedy
// still matters: it clears the lane *instantly* (this turn) instead of costing
// you up to N turns, and lets the lane be re-hazarded fresh.

/** Total turns a fresh blocking hazard sits before it self-heals (UI ring max). */
export const SELF_HEAL_MAX = SELF_HEAL_N

/** Turns remaining until the active blocking hazard on `lane` self-heals, or null
 * if self-heal is off / there's no self-healing hazard there. `selfHeal` is the
 * rules flag (state.rules.selfHeal) — passed in so both the engine/AI and the
 * stateless PlayerBoard can call it. The value is reported AS THE VICTIM SEES IT
 * during their play phase: a fresh block (aged to 1 at this turn-start) reads
 * N-1, counting down to 1, then heals on the turn it would hit N. */
export const hazardTurnsLeft = (selfHeal: boolean, p: PlayerState, lane: Lane): number | null => {
  if (!selfHeal || !BLOCKING_LANES.includes(lane)) return null
  const top = topOf(p.battle[lane])
  if (!top) return null
  const def = defOf(top)
  if (def.type !== 'hazard' || isImmune(p, def.kind)) return null
  const age = top.hazardAge ?? 0
  return Math.max(0, SELF_HEAL_N - age)
}

/** Lowest self-heal countdown across all of `p`'s blocking lanes (null = none). */
export const minBlockTurnsLeft = (selfHeal: boolean, p: PlayerState): number | null => {
  let best: number | null = null
  for (const lane of BLOCKING_LANES) {
    const t = hazardTurnsLeft(selfHeal, p, lane)
    if (t != null && (best == null || t < best)) best = t
  }
  return best
}

/** Age every active blocking hazard on `p` by one of `p`'s turns, and sweep any
 * that have now recovered to the discard pile (card conservation intact). Mutates
 * `s`. Returns the kinds that healed this tick (for logging / the release burst).
 * No-op unless the self-healing mode is on. */
function ageAndHealHazards(s: GameState, p: PlayerState): string[] {
  if (!s.rules.selfHeal) return []
  const healed: string[] = []
  for (const lane of BLOCKING_LANES) {
    const top = topOf(p.battle[lane])
    if (!top) continue
    const def = defOf(top)
    if (def.type !== 'hazard' || isImmune(p, def.kind)) continue
    top.hazardAge = (top.hazardAge ?? 0) + 1
    if (top.hazardAge >= SELF_HEAL_N) {
      const card = p.battle[lane].pop()!
      delete card.hazardAge // the card leaves play clean — discard holds no age
      s.discard.push(card)
      healed.push(def.kind)
    }
  }
  return healed
}

/** A normally-played safety doesn't just grant future immunity — it clears the
 * matching hazard currently afflicting you: the offending card is swept off its
 * lane and into the discard (card conservation, same as a self-heal), not merely
 * ignored. Sweeps every lane whose top card is a hazard this safety covers (so
 * Rescue Shuttle lifts both a Tractor Beam and a Black Hole at once). Mutates `s`
 * and returns the swept hazard kinds for logging. */
function sweepImmunizedHazards(s: GameState, p: PlayerState, def: CardDef): string[] {
  const covers = def.immuneTo ?? []
  const swept: string[] = []
  for (const lane of LANES) {
    const top = topOf(p.battle[lane])
    if (!top) continue
    const tdef = defOf(top)
    if (tdef.type === 'hazard' && covers.includes(tdef.kind)) {
      const card = p.battle[lane].pop()!
      delete card.hazardAge // leaves play clean — discard holds no age
      s.discard.push(card)
      swept.push(tdef.kind)
    }
  }
  return swept
}

/** CATCH-UP VALVE: is the player at `seat` trailing by more than the deficit
 * threshold right now? (Pure read of distances — drives the trailing-player edge
 * and the AI's awareness of it.) */
export const isTrailing = (s: GameState, seat: number): boolean => {
  if (!s.rules.catchUp) return false
  const me = s.players[seat]
  const opp = s.players[other(seat)]
  return opp.distance - me.distance > (s.rules.catchUpDeficit ?? CATCHUP_DEFICIT)
}

/** How many top-of-deck cards THIS player's upcoming deck draw should reveal.
 * 1 = a blind draw (no chooser). The single seam that fuses scry + the catch-up
 * valve: the leader gets the base scry reveal (or 1 in classic), the trailing
 * player gets a wider peek so the underdog keeps agency. */
export const drawReveal = (s: GameState, seat: number): number => {
  const trailing = isTrailing(s, seat)
  if (s.rules.scry) {
    const base = s.rules.scryReveal ?? SCRY_REVEAL
    // Trailing player gets the generous catch-up peek (CATCHUP_REVEAL_BOOST),
    // but always at least one card wider than the leader's base in case the base
    // is swept above the boost in the metrics harness.
    return trailing ? Math.max(CATCHUP_REVEAL_BOOST, base + 1) : base
  }
  if (trailing) return s.rules.catchUpReveal ?? CATCHUP_REVEAL // classic + valve: a mini-scry for the underdog
  return 1 // classic blind draw
}

/** THE seam that owns distance-hop legality — every caller (legalMoves, the
 * burst check, the AI) asks this and nobody re-derives it. Assumes the player is
 * already launched and unblocked; this is purely about the VALUE:
 *   · the Tractor Beam speed limit caps you at SPEED_LIMIT_VALUE,
 *   · you may never bank more than MAX_200_PER_PLAYER hyperwarps,
 *   · PRECISION APPROACH forbids any hop that would carry you PAST the line —
 *     that single clause is the whole of the exact-1000 rule.
 */
export const canHop = (p: PlayerState, value: number, exactFinish: boolean): boolean => {
  if (speedLimited(p) && value > SPEED_LIMIT_VALUE) return false
  if (value === 200 && p.count200 >= MAX_200_PER_PLAYER) return false
  if (exactFinish && p.distance + value > WIN_DISTANCE) return false
  return true
}

/** Whether this player could legally PLAY a distance card right now (started, not
 * blocked, holds a card whose value clears the speed-limit / 200-cap / exact-finish
 * rules). The momentum BURST is only offered when this is true, so it's never a
 * dead button — including in PRECISION APPROACH, where a hand of overshooting
 * cards leaves you with nothing to chain. */
export const canPlayDistance = (p: PlayerState, exactFinish = false): boolean => {
  if (!p.started || activeHazard(p) !== null) return false
  return p.hand.some((c) => {
    const def = defOf(c)
    return def.type === 'distance' && canHop(p, def.value ?? 0, exactFinish)
  })
}

/** MOMENTUM: is this player's meter full and spendable into a BREAKAWAY burst? */
export const canBurst = (s: GameState, seat: number): boolean =>
  s.rules.momentum &&
  s.phase === 'play' &&
  s.turn === seat &&
  s.breakaway === null &&
  s.momentum[seat] >= MOMENTUM_CAP &&
  canPlayDistance(s.players[seat], s.rules.exactFinish)

/** Can `attacker`'s hand hazard `target` right now? (ignores Slingshot) */
export const canAttack = (target: PlayerState, hazardKind: string): boolean => {
  if (!target.started || isImmune(target, hazardKind) || target.distance >= WIN_DISTANCE) return false
  const lane = CARD_DEFS[hazardKind].lane!
  // Tractor Beam (speed limit) can be applied even over a blocking hazard, as
  // long as they aren't already speed-limited. Blocking hazards need a clear lane.
  if (lane === SPEED_LANE) return topHazardOfLane(target, SPEED_LANE) === null
  return activeHazard(target) === null
}

export interface NewGameOptions {
  names?: [string, string]
  aiSeats?: number[]
  seed?: number
  /** gameplay-mode rules to bake into this game (classic if omitted). */
  rules?: Partial<GameRules>
}

export function createGame(opts: NewGameOptions = {}): GameState {
  const seed = opts.seed ?? (Date.now() >>> 0)
  const rng = mulberry32(seed)
  const deck = shuffle(buildDeck(), rng)
  const names = opts.names ?? ['You', 'Computer']
  const aiSeats = opts.aiSeats ?? [1]

  const players: PlayerState[] = [0, 1].map((seat) => ({
    seat,
    name: names[seat],
    isAI: aiSeats.includes(seat),
    hand: [],
    distance: 0,
    distancePile: [],
    started: false,
    battle: emptyBattle(),
    safeties: [],
    coupSafeties: [],
    coupFourres: 0,
    count200: 0,
    trail: [],
  }))

  for (let i = 0; i < HAND_SIZE; i++) {
    for (const p of players) p.hand.push(deck.pop()!)
  }

  const rules = resolveRules(opts.rules)
  // IGNITION START: trade a random card in an Ignition-less hand for the next
  // Ignition in the shuffled deck (same seed → same deal).
  if (rules.startIgnition) {
    for (const p of players) {
      if (p.hand.some((c) => c.kind === 'ignition')) continue
      let at = deck.length - 1
      while (at >= 0 && deck[at].kind !== 'ignition') at--
      if (at < 0) continue
      const slot = Math.floor(rng() * p.hand.length)
      ;[p.hand[slot], deck[at]] = [deck[at], p.hand[slot]]
    }
  }
  // PRECISION APPROACH changes the goal itself, so the opening line has to say so.
  const goal = rules.exactFinish
    ? `Race to EXACTLY ${WIN_DISTANCE} light-years — no overshooting.`
    : `Race to ${WIN_DISTANCE} light-years.`

  return {
    deck,
    discard: [],
    players,
    turn: 0,
    phase: 'draw',
    winner: null,
    logSeq: 1,
    lastSlingshot: null,
    rules,
    scry: null,
    catchUpScry: false,
    momentum: [0, 0],
    breakaway: null,
    drawsLeft: perTurn(rules),
    actionsLeft: perTurn(rules),
    lastHeal: null,
    log: [{ id: 0, seat: -1, text: `${goal} ${names[0]} launches first.`, kind: 'info' }],
  }
}

export function legalMoves(state: GameState): Move[] {
  if (state.phase === 'roundOver') return []
  const me = state.players[state.turn]

  if (state.phase === 'scry') {
    // SCRY: pick exactly one of the revealed top-of-deck cards.
    return (state.scry ?? []).map((c) => ({ type: 'pick', uid: c.uid }))
  }

  if (state.phase === 'draw') {
    // Draw from the deck, or take the top of the discard pile instead. Once the
    // deck is empty we stop offering draws (end-game: play/discard until stuck)
    // so discard-recycling can't loop forever.
    if (state.deck.length === 0) return [{ type: 'draw', source: 'deck' }]
    const moves: Move[] = [{ type: 'draw', source: 'deck' }]
    if (state.discard.length > 0) moves.push({ type: 'draw', source: 'discard' })
    return moves
  }

  const moves: Move[] = []
  const opp = state.players[other(state.turn)]
  const hzr = activeHazard(me)

  for (const card of me.hand) {
    const def = defOf(card)
    switch (def.type) {
      case 'distance':
        // Speed limit, the two-200 cap and PRECISION APPROACH's no-overshoot rule
        // all live in canHop — see there. Classic lets you sail past 1000.
        if (me.started && !hzr && canHop(me, def.value ?? 0, state.rules.exactFinish)) {
          moves.push({ type: 'play', uid: card.uid })
        }
        break
      case 'remedy':
        if (def.isGo) {
          if (!me.started || hzr === 'black-hole') moves.push({ type: 'play', uid: card.uid })
        } else {
          const laneHzr = topHazardOfLane(me, def.lane!)
          if (laneHzr && CARD_DEFS[laneHzr].fixedBy === def.kind) moves.push({ type: 'play', uid: card.uid })
        }
        break
      case 'safety':
        moves.push({ type: 'play', uid: card.uid })
        break
      case 'hazard':
        if (canAttack(opp, def.kind)) moves.push({ type: 'play', uid: card.uid, targetSeat: opp.seat })
        break
    }
  }

  // MOMENTUM: a full, spendable meter unlocks the BREAKAWAY burst (a bonus
  // distance play). Offered only when there's actually a distance to follow with.
  if (canBurst(state, state.turn)) moves.push({ type: 'burst' })

  for (const card of me.hand) moves.push({ type: 'discard', uid: card.uid })
  return moves
}

type LogCards = Pick<LogEntry, 'card' | 'against' | 'act' | 'hidden'>

function pushLog(s: GameState, seat: number, text: string, kind: LogKind, cards: LogCards = {}) {
  s.log.push({ id: s.logSeq++, seat, text, kind, ...cards })
}

/** Draws and actions per turn: two each under DRAW TWO, PLAY TWO, else one. */
const perTurn = (rules: GameRules): number => (rules.drawTwo ? 2 : 1)

/** A draw just landed in the mover's hand: draw again, or move on to play. A
 *  second draw is only offered while the deck has cards (an empty deck offers
 *  nothing but the no-op draw, so we skip straight to play). */
function afterDraw(s: GameState) {
  const left = (s.drawsLeft ?? 1) - 1
  s.drawsLeft = Math.max(0, left)
  s.phase = left > 0 && s.deck.length > 0 ? 'draw' : 'play'
}

/** A play or discard just resolved: the mover goes again if they have an action
 *  left and a card to spend it on, otherwise the turn passes. */
function endAction(s: GameState, me: PlayerState) {
  const left = (s.actionsLeft ?? 1) - 1
  if (left > 0 && me.hand.length > 0) {
    s.actionsLeft = left
    return
  }
  endTurn(s)
}

function endTurn(s: GameState) {
  if (s.phase === 'roundOver') return
  // stalemate: nobody can draw and nobody can act
  if (s.deck.length === 0 && s.players.every((p) => p.hand.length === 0)) {
    finishByDistance(s)
    return
  }
  s.turn = other(s.turn)
  s.phase = 'draw'
  beginTurnFor(s, s.players[s.turn])
}

/** Hook run as control passes to a player: self-healing hazards age + recover.
 * (No-op unless the selfHeal mode is on.) */
function beginTurnFor(s: GameState, p: PlayerState) {
  s.drawsLeft = s.actionsLeft = perTurn(s.rules)
  const healed = ageAndHealHazards(s, p)
  for (const kind of healed) {
    s.lastHeal = { id: s.logSeq, seat: p.seat, hazardKind: kind }
    pushLog(s, p.seat, `${p.name}'s ${CARD_DEFS[kind].title} clears on its own — lane recovered.`, 'remedy', {
      card: kind,
      act: 'heal',
    })
  }
}

/** THE seam where a safety / Slingshot's bonus is paid out.
 *
 * NAVIGATOR'S LEDGER: it pays nothing to the track — the ledger banks it as points
 * at the end of the round instead (see `scoreRound`), so the light-year total is
 * purely the distance you flew.
 *
 * PRECISION APPROACH (ledger off): the bonus still advances you, but it is CLAMPED
 * to the finish line. A safety can never be an illegal play — it is your immunity
 * and it sweeps your lane — so instead of forbidding the overshoot we let it set
 * you down on exactly WIN_DISTANCE.
 *
 * Returns the light-years actually added, so the caller can word its log line. */
function awardMileage(s: GameState, p: PlayerState, mileage: number, safety: string): number {
  if (s.rules.ledgerScoring) return 0
  const gain = s.rules.exactFinish ? Math.max(0, Math.min(mileage, WIN_DISTANCE - p.distance)) : mileage
  p.distance += gain
  if (gain > 0) (p.trail ??= []).push({ v: gain, kind: safety, bonus: true })
  return gain
}

/** How a bonus reads in the log, given where it actually landed: on the track as
 * light-years, or in the ledger as points. */
const bonusText = (s: GameState, gained: number, banked: number): string =>
  s.rules.ledgerScoring ? `+${banked} pts banked` : `+${gained} ly`

function winRound(s: GameState, seat: number) {
  s.winner = seat
  s.phase = 'roundOver'
  pushLog(s, seat, `${s.players[seat].name} reaches ${WIN_DISTANCE} light-years and wins the round!`, 'win')
}

function finishByDistance(s: GameState) {
  s.phase = 'roundOver'
  const [a, b] = s.players
  s.winner = a.distance === b.distance ? null : a.distance > b.distance ? a.seat : b.seat
  pushLog(s, -1, 'The deck is spent — the race is called.', 'info')
}

export function applyMove(state: GameState, move: Move): GameState {
  if (state.phase === 'roundOver') return state
  const s: GameState = structuredClone(state)
  const me = s.players[s.turn]

  if (move.type === 'pass') {
    endTurn(s)
    return s
  }

  if (move.type === 'draw') {
    if (move.source === 'discard' && s.discard.length > 0) {
      // The top of the discard is already face-up — no scry there, just take it.
      const card = s.discard.pop()!
      me.hand.push(card)
      pushLog(s, me.seat, `${me.name} takes ${defOf(card).title} from the discard pile.`, 'info', {
        card: card.kind,
        act: 'take',
      })
      afterDraw(s)
      return s
    }
    if (s.deck.length > 0) {
      // SCRY / CATCH-UP seam: reveal the top N cards and let the player pick one
      // (resolved in the 'pick' branch). drawReveal fuses both modes — N>1 when
      // scry is on OR the catch-up valve has opened for this trailing player.
      // Needs ≥2 cards to be a real choice — deck ≤1 falls through to a blind draw.
      const reveal = Math.min(drawReveal(s, me.seat), s.deck.length)
      if (reveal > 1) {
        // mark a catch-up episode when the valve (not plain scry) earned the peek
        s.catchUpScry = isTrailing(s, me.seat)
        s.scry = s.deck.splice(s.deck.length - reveal, reveal).reverse() // top-of-deck first
        s.phase = 'scry'
        return s
      }
      me.hand.push(s.deck.pop()!)
    }
    afterDraw(s)
    return s
  }

  if (move.type === 'pick') {
    // SCRY: take the chosen revealed card; the leftovers return to the BOTTOM of
    // the deck (predictable cycle, no deck-composition change).
    if (s.phase !== 'scry' || !s.scry) return state
    const pickIdx = s.scry.findIndex((c) => c.uid === move.uid)
    if (pickIdx < 0) return state
    const [picked] = s.scry.splice(pickIdx, 1)
    me.hand.push(picked)
    const leftovers = s.scry
    const wasCatchUp = s.catchUpScry
    s.scry = null
    s.catchUpScry = false
    if (leftovers.length) s.deck.unshift(...leftovers) // unshift = under the deck (top is array end)
    pushLog(
      s,
      me.seat,
      wasCatchUp
        ? `${me.name} catches a tailwind and scouts the stars — takes ${defOf(picked).title}.`
        : `${me.name} scouts the stars and takes ${defOf(picked).title}.`,
      'info',
      // straight off the deck into a hand: private to the mover (see `hidden`)
      { card: picked.kind, act: 'take', hidden: true },
    )
    afterDraw(s)
    return s
  }

  if (move.type === 'burst') {
    // MOMENTUM: spend a full meter for a BREAKAWAY — drain the charge to 0 and owe
    // this player one bonus distance play. The turn stays open (same mover) so
    // their next distance hop is free; playing it clears `breakaway`.
    if (!canBurst(s, s.turn)) return state
    s.momentum[me.seat] = 0
    s.breakaway = me.seat
    pushLog(s, me.seat, `${me.name} hits a BREAKAWAY — momentum unleashed for a free jump!`, 'coup')
    return s
  }

  const idx = me.hand.findIndex((c) => c.uid === move.uid)
  if (idx < 0) return state
  const card = me.hand[idx]
  const def = defOf(card)

  if (move.type === 'discard') {
    me.hand.splice(idx, 1)
    s.discard.push(card)
    pushLog(s, me.seat, `${me.name} discards ${def.title}.`, 'info', { card: def.kind, act: 'discard' })
    endAction(s, me)
    return s
  }

  // move.type === 'play'
  switch (def.type) {
    case 'distance': {
      me.hand.splice(idx, 1)
      me.distancePile.push(card)
      me.distance += def.value ?? 0
      ;(me.trail ??= []).push({ v: def.value ?? 0, kind: def.kind })
      if (def.value === 200) me.count200++
      pushLog(s, me.seat, `${me.name} warps ${def.value} ly — now at ${me.distance}.`, 'distance', {
        card: def.kind,
      })
      if (me.distance >= WIN_DISTANCE) {
        winRound(s, me.seat)
        return s
      }
      // MOMENTUM: a BREAKAWAY (burst just spent) keeps the turn OPEN for one bonus
      // distance hop — this is that hop, so consume the flag and DON'T end the turn
      // (the player gets to play again immediately → the free double-jump).
      if (s.rules.momentum && s.breakaway === me.seat) {
        s.breakaway = null
        return s
      }
      // Otherwise a clean distance play BANKS +1 charge (capped), then the turn ends.
      if (s.rules.momentum && s.momentum[me.seat] < MOMENTUM_CAP) s.momentum[me.seat]++
      endAction(s, me)
      return s
    }

    case 'remedy': {
      const laneHzr = topHazardOfLane(me, def.lane!) // the hazard this remedy is clearing, if any
      me.hand.splice(idx, 1)
      // remedy stays in play — laid on top of the hazard's lane pile
      me.battle[def.lane!].push(card)
      if (def.isGo && !me.started) {
        me.started = true
        pushLog(s, me.seat, `${me.name} fires Ignition — engines hot.`, 'remedy', { card: def.kind })
      } else if (laneHzr && CARD_DEFS[laneHzr].fixedBy === def.kind) {
        pushLog(s, me.seat, `${me.name} clears ${CARD_DEFS[laneHzr].title} with ${def.title}.`, 'remedy', {
          card: def.kind,
          against: [laneHzr],
        })
      } else {
        pushLog(s, me.seat, `${me.name} plays ${def.title}.`, 'remedy', { card: def.kind })
      }
      endAction(s, me)
      return s
    }

    case 'safety': {
      me.hand.splice(idx, 1)
      me.safeties.push(def.kind)
      // revealing a safety also pays a bonus — onto the track, or into the ledger
      const gained = awardMileage(s, me, SAFETY_MILEAGE, def.kind)
      // Rescue Shuttle covers the Stop lane → it doubles as a green light, so it
      // launches you even if you never fired Ignition.
      if (grantsGreenLight(def)) me.started = true
      // immunity is now permanent; any matching hazard already afflicting you is
      // swept off its lane to the discard right now (not just ignored) — the board
      // clears the instant you're immune.
      const swept = sweepImmunizedHazards(s, me, def)
      const clears = swept.length ? ` Clears ${swept.map((k) => CARD_DEFS[k].title).join(' + ')}.` : ''
      pushLog(
        s,
        me.seat,
        `${me.name} reveals ${def.title} — immune, ${bonusText(s, gained, SCORE_SAFETY)} (now ${me.distance} ly).${clears}`,
        'safety',
        { card: def.kind, against: swept.length ? swept : undefined },
      )
      if (me.distance >= WIN_DISTANCE) {
        winRound(s, me.seat)
        return s
      }
      endAction(s, me)
      return s
    }

    case 'hazard': {
      const target = s.players[move.targetSeat ?? other(s.turn)]
      me.hand.splice(idx, 1)

      // Slingshot (formerly coup-fourré): target holds the matching safety →
      // instantly reveals it, the hazard is discarded, +200 ly, then they draw
      // and take their turn.
      const safetyIdx = target.hand.findIndex((c) => (defOf(c).immuneTo ?? []).includes(def.kind))
      if (safetyIdx >= 0) {
        const safetyCard = target.hand[safetyIdx]
        const sdef = defOf(safetyCard)
        target.hand.splice(safetyIdx, 1)
        target.safeties.push(sdef.kind)
        target.coupSafeties.push(sdef.kind) // mark it for the sideways board render
        target.coupFourres++
        // Worth double a plain reveal either way: +200 ly on the track, or the
        // safety's 100 plus the Slingshot's own 100 in the ledger.
        const slungBy = awardMileage(s, target, SLINGSHOT_MILEAGE, sdef.kind)
        if (grantsGreenLight(sdef)) target.started = true // Rescue Shuttle also launches you
        s.discard.push(card) // the hazard is sent to the discard pile
        if (s.deck.length > 0) target.hand.push(s.deck.pop()!) // replacement draw
        pushLog(
          s,
          target.seat,
          `SLINGSHOT! ${target.name} dodges ${def.title} with ${sdef.title}. ${bonusText(
            s,
            slungBy,
            SCORE_SAFETY + SCORE_SLINGSHOT,
          )} (now ${target.distance} ly).`,
          'coup',
          { card: sdef.kind, against: [def.kind] },
        )
        s.lastSlingshot = {
          id: s.logSeq,
          seat: target.seat,
          attacker: me.seat,
          hazardKind: def.kind,
          safetyKind: sdef.kind,
        }
        if (target.distance >= WIN_DISTANCE) {
          winRound(s, target.seat)
          return s
        }
        // DRAW TWO, PLAY TWO: a Slingshot on the attacker's FIRST action resolves in
        // full (reveal, bonus, replacement draw above), then the attacker takes
        // their second action. Otherwise the initiative swings to the defender.
        if ((s.actionsLeft ?? 1) > 1 && me.hand.length > 0) {
          s.actionsLeft = (s.actionsLeft ?? 1) - 1
          return s
        }
        s.turn = target.seat // initiative swings to the defender, who takes a turn
        s.phase = 'draw'
        beginTurnFor(s, target) // their lanes age as control reaches them
        return s
      }

      target.battle[def.lane!].push(card)
      pushLog(s, me.seat, `${me.name} hits ${target.name} with ${def.title}.`, 'hazard', { card: def.kind })
      endAction(s, me)
      return s
    }
  }

  return s
}

/** What a Slingshot pays, in whichever currency the active mode pays it: distance
 * on the track, or points in the ledger. The two happen to come to the same 200,
 * so only the UNIT changes on screen — one place owns that so the hero caption and
 * the DOM fallback can never disagree. */
export const slingshotReward = (rules: GameRules): { amount: number; unit: string } =>
  rules.ledgerScoring
    ? { amount: SCORE_SAFETY + SCORE_SLINGSHOT, unit: 'pts' }
    : { amount: SLINGSHOT_MILEAGE, unit: 'ly' }

export interface ScoreLine {
  label: string
  icon: string
  points: number
}
export interface PlayerScore {
  seat: number
  name: string
  lines: ScoreLine[]
  total: number
}

export function scoreRound(state: GameState): PlayerScore[] {
  if (state.rules.ledgerScoring) return scoreLedger(state)

  // CLASSIC: the score IS the light-year total. Safeties/slingshots are already
  // folded into p.distance as mileage, so we just break the total back out for
  // display.
  return state.players.map((p) => {
    const travel = p.distancePile.reduce((n, c) => n + (defOf(c).value ?? 0), 0)
    const safetyMileage = p.distance - travel
    const lines: ScoreLine[] = [{ label: `Travel · ${travel} ly`, icon: '🚀', points: travel }]
    if (safetyMileage > 0)
      lines.push({ label: `Safety mileage · ${safetyMileage} ly`, icon: '🛡️', points: safetyMileage })
    return { seat: p.seat, name: p.name, lines, total: p.distance }
  })
}

/** NAVIGATOR'S LEDGER: the Mille Bornes end-of-round accounting.
 *
 * Distance scores a point per light-year FLOWN (safeties never touched the track
 * in this mode). Everything after it is a bonus banked off the track — which is
 * the whole point of the mode: a safety wins you no ground, so its value is the
 * immunity plus what it's worth here, and doubling it via a Slingshot is the real
 * prize. The four trip bonuses go solely to the pilot who completed the 1000.
 *
 * `state.deck.length === 0` is a faithful read of "the draw pile was already spent
 * when the trip completed" — the round ends the instant someone crosses, so the
 * deck can't be drawn down afterwards. */
function scoreLedger(state: GameState): PlayerScore[] {
  return state.players.map((p) => {
    const opp = state.players[other(p.seat)]
    const lines: ScoreLine[] = [{ label: `Distance flown · ${p.distance} ly`, icon: '🚀', points: p.distance }]
    const add = (label: string, icon: string, points: number) => {
      if (points > 0) lines.push({ label, icon, points })
    }

    add(`Safeties · ${p.safeties.length}`, '🛡️', p.safeties.length * SCORE_SAFETY)
    if (p.safeties.length === SAFETY_COUNT) add('All four safeties', '🛡️', SCORE_ALL_SAFETIES)
    add(`Slingshots · ${p.coupFourres}`, '⚡', p.coupFourres * SCORE_SLINGSHOT)

    if (state.winner === p.seat && p.distance >= WIN_DISTANCE) {
      add('Trip completed', '🏁', SCORE_TRIP_COMPLETED)
      if (p.count200 === 0) add('Safe trip · no hyperwarps', '🏁', SCORE_SAFE_TRIP)
      if (state.deck.length === 0) add('Delayed action · deck was spent', '🏁', SCORE_DELAYED_ACTION)
      if (opp.distance === 0) add('Shutout · rival never moved', '🏆', SCORE_SHUTOUT)
    }

    return { seat: p.seat, name: p.name, lines, total: lines.reduce((n, l) => n + l.points, 0) }
  })
}
