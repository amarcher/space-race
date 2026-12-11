type Gtag = (...args: unknown[]) => void

/** GA4 event, when gtag is on the page: index.html loads it on the web and iOS
 * only, never on the child-directed Android ships, so this is a no-op there. */
export function gaEvent(name: string, params: Record<string, unknown> = {}) {
  const gtag = (window as { gtag?: Gtag }).gtag
  if (typeof gtag === 'function') gtag('event', name, params)
}
