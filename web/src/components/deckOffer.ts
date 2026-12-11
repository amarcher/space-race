import { Capacitor } from '@capacitor/core'
import { UNIT_PRICE_CENTS } from '../shop/constants'

// The printed deck, offered from inside the game (the end screen and the menu).
// Web only: both Android ships are child-directed (Play Families, Amazon Kids;
// see index.html), and an outbound purchase link there needs its own review, so
// the native apps skip it for now. A staged screenshot frame (?stage=) carries
// no offer either.
export const DECK_OFFER =
  typeof window !== 'undefined' &&
  !Capacitor.isNativePlatform() &&
  !new URLSearchParams(window.location.search).has('stage')

/** The shop's order section, tagged with where in the game the tap came from. */
export const deckUrl = (from: 'end_screen' | 'menu') =>
  `/shop?utm_source=game&utm_medium=${from}&utm_campaign=deck#get-the-game`

export const DECK_PRICE = `$${(UNIT_PRICE_CENTS / 100).toFixed(2)}`

type Gtag = (...args: unknown[]) => void
/** GA4 event, when gtag is on the page (web + iOS; never the Android ships). */
export function gaEvent(name: string, params: Record<string, unknown>) {
  const gtag = (window as { gtag?: Gtag }).gtag
  if (typeof gtag === 'function') gtag('event', name, params)
}
