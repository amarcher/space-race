// Where the landscape (16:9, `.wide.*`) hero clips live, and whether this
// device has them.
//
//   web      same origin, beside the portrait heroes (`/cards/video/…`).
//   iPad     shipped in the app as iPad-only asset-catalog data sets, so app
//            thinning leaves them out of iPhone downloads. The WideClips plugin
//            (ios/App/App/SceneDelegate.swift) unpacks them to Caches on first
//            launch after an install or update and returns that folder.
//   Android  Google Play: an install-time asset pack targeted at the tablet
//            device group (android/wideclips). Amazon: copied into the APK.
//            Either way they land at `public/wide/…` and are served as `/wide/…`.
//   phones   never get them, so the app keeps the portrait heroes there.
//
// Nothing is ever streamed: until `initWideClips` has found local copies, a
// native app simply reports no wide clips and plays portrait.

import { Capacitor, registerPlugin } from '@capacitor/core'

interface WideClipsPlugin {
  prepare(): Promise<{ path?: string }>
}
const WideClips = registerPlugin<WideClipsPlugin>('WideClips')

// web: '/', native: a base URL ending in '/' once local copies are confirmed.
let base: string | null = Capacitor.isNativePlatform() ? null : '/'

/** Find this device's local wide clips (native only). Safe to call more than once. */
export async function initWideClips(): Promise<void> {
  if (base !== null) return
  try {
    if (Capacitor.getPlatform() === 'ios') {
      const { path } = await WideClips.prepare()
      if (path) base = Capacitor.convertFileSrc(path.endsWith('/') ? path : `${path}/`)
    } else if (Capacitor.getPlatform() === 'android') {
      const res = await fetch('/wide/manifest.json', { cache: 'no-store' })
      if (res.ok) base = '/wide/'
    }
  } catch {
    // no pack on this device (a phone) or it failed to unpack: stay portrait
  }
}

/** True when a landscape clip can play right now: the device has them and the screen is landscape. */
export function wideAvailable(): boolean {
  return base !== null && typeof window !== 'undefined' && window.innerWidth > window.innerHeight
}

/** URL of a wide clip given its path under public/, e.g. `cards/video/x.wide.hero.mp4`. */
export function wideUrl(path: string): string {
  return `${base ?? '/'}${path}`
}
