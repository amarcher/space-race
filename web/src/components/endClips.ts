// The win / loss hero clips, preloaded in FULL before the race ends.
//
// A warm HTTP cache isn't enough: on a slow connection the <video> still
// negotiates byte ranges when the takeover mounts, so the celebration stalls
// (seen on a phone at 5G-but-weak signal). Instead both clips for this viewport
// are fetched whole into Blobs once the race is far enough along to end soon,
// and the takeover plays from the in-memory object URL: zero network at the
// moment it matters. ~1MB each on phones, ~3-6MB on wide screens.

import { wideAvailable, wideUrl } from '../game/wideClips'

// BUMP whenever a clip/poster is re-exported (stale byte ranges otherwise).
const ASSET_V = '?v=5'
const WIDE_MIN_PX = 768

// A landscape screen gets the 16:9 cut (`.wide.hero.mp4`): the portrait hero
// cover-cropped onto it keeps only a thin middle strip, blown up and soft.
// Web, or tablets' local copies in the app (see game/wideClips.ts).

// Which outcomes have a 16:9 cut (both, since the second takes: the first win
// had the pilot's fist through the canopy and the first lose ship morphed).
const WIDE_OUTCOMES = new Set<'win' | 'lose'>(['win', 'lose'])
const wideFor = (outcome: 'win' | 'lose') => WIDE_OUTCOMES.has(outcome) && wideAvailable()

const posterUrl = (outcome: 'win' | 'lose'): string =>
  wideFor(outcome)
    ? wideUrl(`win/${outcome}-poster.wide.jpg${ASSET_V}`)
    : `/win/${outcome}-poster.jpg${ASSET_V}`

export const END_POSTER = {
  get win() { return posterUrl('win') },
  get lose() { return posterUrl('lose') },
}

const clipUrl = (outcome: 'win' | 'lose'): string => {
  const wide = typeof window !== 'undefined' && window.innerWidth >= WIDE_MIN_PX
  if (wideFor(outcome)) return wideUrl(`win/${outcome}-hero.wide.hero.mp4${ASSET_V}`)
  return `/win/${outcome}-hero${wide ? '.hero' : ''}.mp4${ASSET_V}`
}

const blobs = new Map<string, string>()
const pending = new Set<string>()

/** Fetch both outcome clips for this viewport into memory, once each. */
export function warmEndClips(): void {
  if (typeof window === 'undefined') return
  for (const outcome of ['win', 'lose'] as const) {
    const url = clipUrl(outcome)
    if (blobs.has(url) || pending.has(url)) continue
    pending.add(url)
    fetch(url)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((b) => blobs.set(url, URL.createObjectURL(b)))
      .catch(() => {})
      .finally(() => pending.delete(url))
  }
}

/** The src to play: the in-memory copy when it's ready, else the network URL. */
export const endClipSrc = (outcome: 'win' | 'lose'): string => {
  const url = clipUrl(outcome)
  return blobs.get(url) ?? url
}
