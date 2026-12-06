// OAuth client IDs are public identifiers (PKCE / browser token flow), not secrets.
export const SPOTIFY_CLIENT_ID = '6953b35c9bec41bba4ead0f88720fb26'
export const GOOGLE_CLIENT_ID =
  '707448800185-56k8in619poo21c0peg21v586vtdderc.apps.googleusercontent.com'

/** Absolute URL of the app root, e.g. https://guyguye.github.io/gym-app/ */
export function appRootUrl(): string {
  return new URL(import.meta.env.BASE_URL, location.origin).toString()
}
