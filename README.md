# אימון: ליווי במכון

PWA אישי לאייפון שמלווה אימון כוח במכון: התרגיל הבא ומספר המכשיר, סטים וחזרות, משקלים ממולאים מהפעם הקודמת, טיימר מנוחה עם צליל רך, שליטה ב-Spotify, ורישום ב-Google Health.

- כתובת: https://guyguye.github.io/gym-app/
- פיתוח: `npm install && npm run dev` (http://127.0.0.1:5173/gym-app/)
- התוכנית המקורית: `src/data/program.ts`
- פריסה: כל push ל-`main` נפרס אוטומטית דרך GitHub Actions.
- התראה בסוף מנוחה כשהטלפון נעול: Cloudflare Worker בתיקייה `worker/`, שמתזמן Web Push עם Durable Object. פריסה: `cd worker && npm i && npx wrangler deploy`. המפתח הפרטי של VAPID נשמר כ-secret בשם `VAPID_PRIVATE_JWK`, והמפתח הציבורי ב-`src/config.ts`.
- הדגמות התרגילים: תמונות מ-[free-exercise-db](https://github.com/yuhonas/free-exercise-db) (Public Domain).
