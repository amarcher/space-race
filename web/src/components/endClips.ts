// The win / loss hero clips, preloaded in FULL before the race ends.
//
// A warm HTTP cache isn't enough: on a slow connection the <video> still
// negotiates byte ranges when the takeover mounts, so the celebration stalls
// (seen on a phone at 5G-but-weak signal). Instead both clips for this viewport
// are fetched whole into Blobs once the race is far enough along to end soon,
// and the takeover plays from the in-memory object URL: zero network at the
// moment it matters. ~1MB each on phones, ~3-6MB on wide screens.

import { Capacitor } from '@capacitor/core'

// BUMP whenever a clip/poster is re-exported (stale byte ranges otherwise).
const ASSET_V = '?v=5'
const WIDE_MIN_PX = 768

// A landscape screen gets the 16:9 cut (`.wide.hero.mp4`): the portrait hero
// cover-cropped onto it keeps only a thin middle strip, blown up and soft.
// Web only for now: the app bundles leave the .wide files out (see the swap
// steps in scripts/build-hevc.sh and build-android-media.sh), so the native
// apps keep the portrait heroes. Tablets could stream these from the web later.
const landscape = () =>
  typeof window !== 'undefined' && !Capacitor.isNativePlatform() && window.innerWidth > window.innerHeight

// Which outcomes have a 16:9 cut (both, since the second takes: the first win
// had the pilot's fist through the canopy and the first lose ship morphed).
const WIDE_OUTCOMES = new Set<'win' | 'lose'>(['win', 'lose'])
const wideFor = (outcome: 'win' | 'lose') => WIDE_OUTCOMES.has(outcome) && landscape()

const posterUrl = (outcome: 'win' | 'lose'): string =>
  `/win/${outcome}-poster${wideFor(outcome) ? '.wide' : ''}.jpg${ASSET_V}`

export const END_POSTER = {
  get win() { return posterUrl('win') },
  get lose() { return posterUrl('lose') },
}

const clipUrl = (outcome: 'win' | 'lose'): string => {
  const wide = typeof window !== 'undefined' && window.innerWidth >= WIDE_MIN_PX
  const shape = wideFor(outcome) ? '.wide.hero' : wide ? '.hero' : ''
  return `/win/${outcome}-hero${shape}.mp4${ASSET_V}`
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
