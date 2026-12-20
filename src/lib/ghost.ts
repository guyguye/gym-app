// iOS fires `click` after a full-screen overlay disappears on `pointerdown`/timeout,
// landing on whatever is underneath ("ghost click"). Overlays mark when they close,
// and tappable controls ignore taps right after.
let closedAt = 0
export const markOverlayClosed = () => {
  closedAt = Date.now()
}
export const recentlyClosed = (ms = 600) => Date.now() - closedAt < ms
