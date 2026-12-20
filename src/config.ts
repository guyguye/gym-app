// OAuth client IDs are public identifiers (PKCE / browser token flow), not secrets.
export const SPOTIFY_CLIENT_ID = '6953b35c9bec41bba4ead0f88720fb26'
export const GOOGLE_CLIENT_ID =
  '707448800185-56k8in619poo21c0peg21v586vtdderc.apps.googleusercontent.com'

/** Absolute URL of the app root, e.g. https://guyguye.github.io/gym-app/ */
export function appRootUrl(): string {
  return new URL(import.meta.env.BASE_URL, location.origin).toString()
}

/** Rest-end push notifications (Cloudflare Worker in /worker). */
export const PUSH_URL = 'https://gym-push.guyguye-gym.workers.dev'
export const VAPID_PUBLIC_KEY = 'BLksy38XgGG1iPQTRxH89BYjqRfqHNjXEYEbUSkQVwpSvy0R4aZMP338itpMY1arH7xvDFrVG2T911xVGw9dP7c'
