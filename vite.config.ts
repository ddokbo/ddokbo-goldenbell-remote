import { defineConfig } from 'vite'
import { cloudflare } from '@cloudflare/vite-plugin'
import { copyFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'

// Only the classroom assets listed here are served to the browser.
const assets = {
  "1.mp3": "sounds/1.mp3",
  "2.mp3": "sounds/2.mp3",
  "3.mp3": "sounds/3.mp3",
  "OFL.txt": "fonts/OFL.txt",
  "Paperlogy-6SemiBold.woff2": "fonts/Paperlogy-6SemiBold.woff2",
  "Paperlogy-7Bold.woff2": "fonts/Paperlogy-7Bold.woff2",
  "Paperlogy-8ExtraBold.woff2": "fonts/Paperlogy-8ExtraBold.woff2",
  "Pretendard-Medium.woff2": "fonts/Pretendard-Medium.woff2",
  "answer-chime.mp3": "sounds/answer-chime.mp3",
  "answer-drum-brass.mp3": "sounds/answer-drum-brass.mp3",
  "app.js": "app.js",
  "awards-theatre.webp": "assets/awards-theatre.webp",
  "awards-victory.mp3": "sounds/awards-victory.mp3",
  "classroom.css": "classroom.css",
  "core.js": "core.js",
  "favicon.png": "assets/favicon.png",
  "goldenbell.html": "index.html",
  "navigation.mp3": "sounds/navigation.mp3",
  "pilot.css": "pilot.css",
  "pilot.js": "pilot.js",
  "qr-license.txt": "qr-license.txt",
  "qr.js": "qr.js",
  "question-handbell.mp3": "sounds/question-handbell.mp3",
  "quiz-theatre.webp": "assets/quiz-theatre.webp",
  "relay-fail.mp3": "sounds/relay-fail.mp3",
  "relay-pass.mp3": "sounds/relay-pass.mp3",
  "relay-tick.mp3": "sounds/relay-tick.mp3",
  "sample.json": "sample.json",
  "stage-audio.js": "stage-audio.js",
  "stage.webp": "assets/stage.webp",
  "style.css": "style.css",
  "title.webp": "assets/title.webp",
  "welcome.jpg": "assets/welcome.jpg"
}
const publicDir = '.classroom'
for (const [source, path] of Object.entries(assets)) {
  const out = join(publicDir, path)
  mkdirSync(dirname(out), {recursive:true})
  copyFileSync(source, out)
}
export default defineConfig({ publicDir, plugins: [cloudflare()] })
