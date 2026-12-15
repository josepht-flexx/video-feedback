# Video Feedback

Drop in a video, mark what to change, send your editor a PDF.

Everything runs in the browser. The video never leaves the computer: there is no server, no account and no upload.

## What it does

- Splits the video into scenes, reads the text on screen and transcribes the speech.
- Lets you add notes at a moment or over a range, and draw boxes, circles and arrows on the picture.
- Runs 25 automatic checks (small or low-contrast text, glitches, loudness, pacing, captions out of sync and more) and lists what it finds in the Flags tab.
- Shows every scene in order in the Storyboard view.
- Exports all notes as a PDF.

## Run it on your computer

There is nothing to install or build. You need [Node.js](https://nodejs.org) only to serve the files:

```
node dev-server.js
```

Then open http://localhost:5178 in Chrome or Edge.

## Put your own copy online

The tool is plain files (HTML, CSS and JavaScript), so any static host works: Vercel, Netlify, GitHub Pages or Cloudflare Pages. Point the host at this folder with no build step and no framework. `dev-server.js` is only for local use.

## Change the checks

Every limit the checks use is in one place: `CONFIG` at the top of [src/checks.js](src/checks.js). The names and fix tips are in `CHECKS` just below it.

## Where things are

| File | What it holds |
|---|---|
| `index.html`, `styles.css` | The page and its look |
| `app.js` | Joins the parts together |
| `analyze.js` | Finds scenes, reads on-screen text, transcribes speech |
| `src/checks.js`, `src/audio.js` | The automatic checks and the loudness meter |
| `src/flags.js`, `src/scenes.js`, `src/storyboard.js`, `src/transcript.js` | The Flags, Scenes, Storyboard and Transcript views |
| `src/notes.js`, `src/timeline.js`, `src/drawing.js` | Notes, the timeline and shapes on the video |
| `src/store.js` | Everything the app remembers |
| `export.js`, `src/pdf.js` | The PDF |

## Add a sign-in (optional)

On Vercel, `middleware.js` can show a sign-in screen that asks for one shared username and password before the tool opens. People stay signed in on the same browser for 30 days; changing the password signs everyone out. In the project's settings, add two environment variables, `SITE_USER` and `SITE_PASSWORD`, then redeploy. Leave them out and the tool stays open to anyone with the link. Other hosts ignore this file.

## Make it yours

Use it, change it, rename it and put your own logo on it: the [MIT licence](LICENSE) allows all of that, including commercial use. The name is in `index.html` (the title and the start screen), and the logo is `favicon.svg`. The main colours are the `--brand` values at the top of `styles.css`.

## Browser

Chrome or Edge on a computer. The tool loads its text reader, speech model and face finder from public CDNs the first time, so it needs an internet connection even though the video stays local.
