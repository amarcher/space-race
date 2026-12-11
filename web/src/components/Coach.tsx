// First-visit coaching: a welcome card, then one tip at a time that points at the
// real thing to touch on the table (the deck, the Ignition card, a number card,
// the fix that unsticks you, a hazard for the rival, a safety). Each tip shows
// once and goes away when the player does what it says (or taps Got it).
//
// On by default only until a first round is finished on this device (prefs.coach,
// see prefs.ts); skipping turns it off, and Settings › How-to-play tips turns it
// back on from the start. Words on the play surface are otherwise avoided for
// pre-readers; these tips are for the grown-up learning the game with them, and
// each one also rings the card or pile it's about.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { CARD_DEFS } from '../game/cards'
import { activeHazard, type GameState, type Move } from '../game'
import { loadCoachSeen, saveCoachSeen } from '../prefs'
import { gaEvent } from '../ga'
import { playSfx } from '../audio/sfx'
import './Coach.css'

type Step = 'welcome' | 'draw' | 'scry' | 'hit' | 'launch' | 'fly' | 'attack' | 'safety' | 'discard' | 'pickup'

interface Tip {
  step: Step
  text: string
  /** CSS selector for what the tip points at; none = a centred card */
  target?: string
  /** draw a ring round the target (only for things with no glow of their own) */
  ring?: boolean
}

/** How long a tip waits for the table to settle before it appears. */
const SETTLE_MS = 450

function pickTip(state: GameState, moves: Move[], seen: Set<string>): Tip | null {
  if (!seen.has('welcome')) return { step: 'welcome', text: '' }
  if (state.turn !== 0) return null
  const me = state.players[0]

  if (state.phase === 'scry' && !seen.has('scry')) {
    return { step: 'scry', text: 'Pick the card you want to keep. The other goes back under the deck.', target: '.scry__row', ring: true }
  }
  if (state.phase === 'draw' && !seen.has('draw')) {
    return { step: 'draw', text: 'Your turn starts with a draw. Tap the deck.', target: '.sp-deck' }
  }
  // the first time there's something on the discard pile you could pick up
  if (state.phase === 'draw' && !seen.has('pickup') && moves.some((m) => m.type === 'draw' && m.source === 'discard')) {
    return {
      step: 'pickup',
      text: "You can take the top card of the discard pile if you want it. You don't have to: drawing from the deck works too.",
      target: '.sp-discard',
    }
  }
  if (state.phase !== 'play') return null

  const plays = moves.filter((m): m is Extract<Move, { type: 'play' }> => m.type === 'play')
  const card = (test: (kind: string, m: Extract<Move, { type: 'play' }>) => boolean) => {
    for (const m of plays) {
      const c = me.hand.find((h) => h.uid === m.uid)
      if (c && test(c.kind, m)) return `[data-uid="${c.uid}"]`
    }
    return undefined
  }

  // nothing playable: the only moves are discards
  if (!plays.length) {
    if (seen.has('discard')) return null
    return {
      step: 'discard',
      text: "Nothing you can play this turn. Drag a card you don't need onto the discard pile to end your turn.",
      target: '.sp-discard',
    }
  }

  const hz = activeHazard(me)
  if (hz && !seen.has('hit')) {
    const d = CARD_DEFS[hz]
    const fixes = new Set([d.fixedBy, ...(d.protectedBy ?? [])])
    const target = card((k) => fixes.has(k))
    if (target) return { step: 'hit', text: `Your rival hit you with ${d.title}! Play the glowing card to fix it and fly again.`, target }
  }
  if (!me.started && !seen.has('launch')) {
    const target = card((k) => k === 'ignition')
    if (target) return { step: 'launch', text: 'Play Ignition to launch your ship. Drag it up onto your track, or tap it and press Play.', target }
  }
  if (me.started && !seen.has('fly')) {
    const target = card((k) => CARD_DEFS[k].type === 'distance')
    if (target) return { step: 'fly', text: 'Number cards fly you that many light-years. First ship to 1,000 wins!', target }
  }
  if (!seen.has('attack')) {
    const target = card((k, m) => CARD_DEFS[k].type === 'hazard' && m.targetSeat === 1)
    if (target) return { step: 'attack', text: 'Hazards stop your rival. Drag this one up onto their track.', target }
  }
  if (!seen.has('safety')) {
    const target = card((k) => CARD_DEFS[k].type === 'safety')
    if (target) return { step: 'safety', text: 'A safety protects you from its hazards for the whole race. Play it any time.', target }
  }
  return null
}

interface CoachProps {
  state: GameState
  /** the current player's legal moves (Table's legalMoves) */
  moves: Move[]
  /** something else has the screen (a flight, a takeover, a dialog): hold the tips */
  quiet: boolean
  /** skip / finished: switch the tips off */
  onOff: (reason: 'skip' | 'done') => void
}

export function Coach({ state, moves, quiet, onOff }: CoachProps) {
  const [seen, setSeen] = useState(() => new Set(loadCoachSeen()))
  const markSeen = (step: Step) =>
    setSeen((prev) => {
      if (prev.has(step)) return prev
      const next = new Set(prev).add(step)
      saveCoachSeen([...next])
      return next
    })

  // the tip the table calls for right now, shown once it has held still a moment
  const wanted = quiet ? null : pickTip(state, moves, seen)
  const wantedKey = wanted ? `${wanted.step}|${wanted.target ?? ''}` : ''
  const [shown, setShown] = useState<Tip | null>(null)
  useEffect(() => {
    if (!wanted) {
      setShown(null)
      return
    }
    const t = window.setTimeout(() => setShown(wanted), wanted.step === 'welcome' ? 600 : SETTLE_MS)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantedKey])

  // a tip that goes away because the player did the thing counts as learned
  const lastShown = useRef<Step | null>(null)
  useEffect(() => {
    const prev = lastShown.current
    if (prev && prev !== 'welcome' && prev !== shown?.step) markSeen(prev)
    lastShown.current = shown?.step ?? null
    if (shown) gaEvent('tutorial_step', { step: shown.step })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown?.step])

  // a round played with the tips on has ended: they've done their job. (Only on
  // the change into roundOver, so turning them on from a finished board keeps them.)
  const prevPhase = useRef(state.phase)
  useEffect(() => {
    if (state.phase === 'roundOver' && prevPhase.current !== 'roundOver') onOff('done')
    prevPhase.current = state.phase
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase])

  // follow the target as the table moves (cards ride springs)
  const [rect, setRect] = useState<DOMRect | null>(null)
  useLayoutEffect(() => {
    if (!shown?.target) {
      setRect(null)
      return
    }
    let raf = 0
    let last = ''
    let lifted: Element | null = null
    const tick = () => {
      const el = document.querySelector(shown.target!)
      // a hand card in the fan: bring it in front of its neighbours
      if (el !== lifted) {
        lifted?.classList.remove('coach-target')
        el?.classList.add('coach-target')
        lifted = el
      }
      const r = el?.getBoundingClientRect() ?? null
      const key = r ? `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}` : ''
      if (key !== last) {
        last = key
        setRect(r)
      }
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => {
      cancelAnimationFrame(raf)
      lifted?.classList.remove('coach-target')
    }
  }, [shown?.target])

  const skip = () => {
    playSfx('ui-click')
    gaEvent('tutorial_skip', { step: shown?.step })
    onOff('skip')
  }

  if (!shown) return null

  if (shown.step === 'welcome') {
    return (
      <div className="coach-welcome" role="dialog" aria-modal="true" aria-labelledby="coach-welcome-title">
        <div className="coach-welcome__card">
          <img className="coach-welcome__ship" src="/ui/ship-marker.png" alt="" />
          <h2 id="coach-welcome-title">Race to 1,000 light-years</h2>
          <p>Play cards to fly your ship to the flag before your rival gets there. Slow them down with hazards on the way.</p>
          <p className="coach-welcome__sub">We'll show you how as you play.</p>
          <div className="coach-welcome__actions">
            <button
              className="coach-btn coach-btn--go"
              autoFocus
              onClick={() => {
                playSfx('ui-click')
                markSeen('welcome')
                setShown(null)
              }}
            >
              Let's race
            </button>
            <button className="coach-btn coach-btn--quiet" onClick={skip}>
              I know how to play
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (!rect) return null
  // above the target when it sits low on the screen (the hand), else below it
  const vw = window.innerWidth
  const vh = window.innerHeight
  const above = rect.top + rect.height / 2 > vh * 0.5
  let width = Math.min(320, vw - 32)
  const cx = rect.left + rect.width / 2
  let left = Math.max(16, Math.min(vw - 16 - width, cx - width / 2))
  // On a phone the tip over your hand would sit on your status card (the hazard
  // a "you've been hit" tip is about): slide it to the right of that card.
  const status = document.querySelector('[data-area="you"] [data-slot="status"] img')?.getBoundingClientRect()
  if (above && status && status.width > 0) {
    const tipTop = rect.top - 14 - 150 // the tallest a tip gets, near enough
    const overlapsY = status.bottom > tipTop && status.top < rect.top - 14
    const overlapsX = status.right > left && status.left < left + width
    const shiftedLeft = status.right + 10
    const shiftedWidth = Math.min(width, vw - 16 - shiftedLeft)
    // only if the arrow can still reach the card from there
    const stillPoints = cx >= shiftedLeft + 24 && cx <= shiftedLeft + shiftedWidth - 24
    if (overlapsY && overlapsX && shiftedWidth >= 200 && stillPoints) {
      left = shiftedLeft
      width = shiftedWidth
    }
  }
  const arrowX = Math.max(24, Math.min(width - 24, cx - left))
  const style: React.CSSProperties = above
    ? { left, width, bottom: vh - rect.top + 14 }
    : { left, width, top: rect.bottom + 14 }

  return (
    <>
      {shown.ring && (
        <div
          className="coach-ring"
          aria-hidden
          style={{ left: rect.left - 6, top: rect.top - 6, width: rect.width + 12, height: rect.height + 12 }}
        />
      )}
      <div className={`coach-tip coach-tip--${shown.step} ${above ? 'coach-tip--above' : 'coach-tip--below'}`} style={style} role="status" key={shown.step}>
        <span className="coach-tip__arrow" style={{ left: arrowX }} aria-hidden />
        <p className="coach-tip__text">{shown.text}</p>
        <div className="coach-tip__actions">
          <button className="coach-btn coach-btn--quiet coach-btn--small" onClick={skip}>
            Skip tips
          </button>
          <button
            className="coach-btn coach-btn--small"
            onClick={() => {
              playSfx('ui-click')
              markSeen(shown.step)
              setShown(null)
            }}
          >
            Got it
          </button>
        </div>
      </div>
    </>
  )
}
