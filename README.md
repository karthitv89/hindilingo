# HindiLingo 🇮🇳

A Duolingo-style app for learning **spoken Hindi** in 60 days, 15 minutes a day – focused on
**cricket with friends 🏏, office chat 💼 and Hindi movies 🎬**.

## What's inside
- **10 units, 40 lessons, 322 phrases** – Basics, Cricket, Office and Movies units interleaved on one learning path.
- **3 levels per lesson** (meet the words → build sentences & listen → type it & say it), plus a review at the end of each unit. That's 130 sessions, about 2 a day for 60 days.
- **Exercise types:** new-phrase cards, multiple choice, tap-the-pairs, word tiles, typing (English letters *or* Devanagari, with typo tolerance), listening, and speaking (microphone).
- **Tracking:** XP, day streak, a daily 15-minute goal ring, a 60-day calendar, "on track / behind" against the plan, accuracy, weak words, achievements.
- **Spaced repetition:** each phrase has a strength score; the *Smart review* brings phrases back just before you'd forget them. Mistakes come back at the end of each lesson.
- **Phrasebook** with audio – quick look-up before a match or a movie.
- Works **offline** once installed. No account, no server, no tracking – progress is stored on the device.

## Run it on the laptop
Requires Node.js (already installed).

```powershell
node server.js
```

Open <http://localhost:8080> in **Chrome or Edge**, then click the **Install** icon at the right of the address bar
(or Settings tab → *Install HindiLingo*). It becomes a normal desktop app with its own icon.

## Put it on the phone
Installing on a phone (with offline support) needs the app on an **HTTPS** address. Free options:
1. **GitHub Pages** – push this folder to a GitHub repo → Settings → Pages → deploy from `main`. Open the URL on your phone in Chrome → ⋮ → *Install app / Add to Home screen*.
2. **Netlify Drop** – drag this folder onto <https://app.netlify.com/drop> and open the URL it gives you on your phone.

Quick test without hosting: run `node server.js` and open the `http://192.168.x.x:8080` address it prints on your phone (same Wi-Fi). That works in the browser, but won't install as an offline app.

## Phone ⇄ laptop progress
Progress is saved per device. Settings → **Copy progress code** on one device, then **Paste progress code** on the other.

## Audio tips
- **Android:** Settings → Google → Text-to-speech → install the Hindi voice.
- **Windows:** Settings → Time & language → Speech → Add voices → *Hindi (India)*, then restart the browser.
- Speaking exercises use the browser's speech recognition (Chrome/Edge, needs internet). Tap *Can't speak now* to skip them.

## Adding phrases
All content is in [`js/content.js`](js/content.js). Each phrase is `["Devanagari", "romanized/alternative", "English/alternative"]`.
After changing files, bump `VERSION` in [`sw.js`](sw.js) so installed copies update.
