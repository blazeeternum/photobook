# WanderMemo

**A personal digital travel journal & photo book — every trip becomes its own beautiful book.**

![Home](docs/screenshots/home.jpg)

WanderMemo is a self-contained, zero-dependency web app. Each trip is bound into a completely independent photo book: an embossed cover, a real page-flip reader, polaroid album pages, a free-form scrapbook editor, a travel journal, a route on a hand-drawn world atlas — and you can export any book as a good-looking **EPUB e-book** or **PDF photo book**.

Everything is stored **privately in your own browser**. No account, no server, no upload — your photos never leave your device.

> **v1.1 — “The Smooth Flip” release.** The page-flip engine was rebuilt: pages now genuinely animate in 3D on desktop and mobile (they used to teleport), *Previous* flips in the correct direction with no content glitches, the mobile flip no longer shows a stray duplicate page hanging outside the book, resizing the window across the phone/desktop breakpoint no longer reloads the app, the book and its controls now always fit laptop screens, the topbar collapses gracefully at tablet widths, map place-name labels no longer pile into an unreadable jumble, and the trip-map popup now opens photos in the lightbox. Full list under [What's New](#whats-new).

| | |
| --- | --- |
| ![Bookshelf](docs/screenshots/shelf.jpg) | ![Page-flip book](docs/screenshots/book-photos.jpg) |
| *Your trips as books on a shelf* | *A real page-flip photo book* |
| ![Scrapbook](docs/screenshots/scrapbook.jpg) | ![Travel atlas](docs/screenshots/map.jpg) |
| *Free-form scrapbook editor* | *Your travel atlas* |

---

## Table of Contents

1. [Quick Start](#quick-start)
2. [What's New in v1.1](#whats-new-in-v11)
3. [What's Inside](#whats-inside)
4. [Exporting Books — EPUB & PDF](#exporting-books--epub--pdf)
5. [User Guide](#user-guide)
6. [Keyboard Shortcuts](#keyboard-shortcuts)
7. [Where Is My Data Stored?](#where-is-my-data-stored)
8. [The Demo Library](#the-demo-library)
9. [Browser Support](#browser-support)
10. [Troubleshooting](#troubleshooting)
11. [Project Structure](#project-structure)
12. [Credits & License](#credits--license)

---

## Quick Start

No build step. No `npm install`. Unzip and read.

### Option 1 — Just open it (easiest)

1. Unzip this folder anywhere (Desktop, Documents, wherever you keep things).
2. Double-click **`index.html`** — or run **`Start-WanderMemo.bat`** (Windows) / **`start-wandermemo-mac.command`** (macOS).
3. Your library opens in the browser.

> Works in Chrome, Edge and Firefox. Some browsers restrict storage on `file://` pages — if you see a storage warning or photos don't appear, use Option 2 (recommended anyway).

### Option 2 — Tiny local server (most reliable, recommended)

With Python installed (it's preinstalled on macOS/Linux; on Windows get it from [python.org](https://www.python.org)):

```bash
cd WanderMemo
python3 -m http.server 8080
```

Then open **http://localhost:8080** in your browser. (Windows: use `python` instead of `python3`.)

To stop the server later, press `Ctrl+C` in that terminal.

### Option 3 — VS Code

Open the folder in VS Code, install the **Live Server** extension, right-click `index.html` → *Open with Live Server*.

---

## What's New in v1.1

The flipbook engine was rebuilt and the whole app got a responsive audit. If you tried v1.0 and saw pages snap instead of turn, this release is for you:

### Page-flip fixes (the big one)
- **Pages now really flip.** A browser quirk (a `display:none → block` change in the same frame as the rotation start) meant the flip transition never started — pages teleported. The engine now arms each leaf while hidden, flushes once it is visible, and only then launches the rotation, so every flip animates in full 3D.
- **Previous was flipping wrong.** The left page leaf was mis-positioned by a CSS selector that never matched (`.leaf.left` vs the real `leafL` class), and the *Previous* animation ran backwards (180° → 0° instead of 0° → 180°). Both fixed — going back now mirrors going forward, with no sudden page swaps.
- **Flips were being cut short.** A `transitionend` listener was also catching a bubbled 0.4 s shadow-fade event from the page faces, ending flips at half rotation. The listener now only accepts the leaf's own transform transition.
- **Mobile flip no longer shows a ghost.** In one-page mode the turning page used to land *outside* the book showing a mirrored copy of the next (or current) page. The flying page now shows a plain paper back, the next page is revealed underneath mid-flip, and the leaf fades out as it leaves.
- **No more full page reloads when resizing.** Crossing the phone/desktop breakpoint used to `location.reload()`. The book now re-lays out in place, keeping your page position.
- **Arrow keys stay in their lane.** While the lightbox or a dialog is open, ← / → no longer turn book pages in the background.

### Desktop & responsive fixes
- **Laptops see the whole book.** The spread now sizes itself to the space actually left below the trip header, so the book *and* its Previous/Next controls fit above the fold down to ~768 px-tall screens; on tight heights the controls pill turns sticky so it is always reachable.
- **Scrapbook editor fits the screen too.** The canvas scales to the viewport height (and stays a healthy size on tall displays).
- **Topbar behaves at every width.** The nav collapses to a burger at ≤ 1000 px (where it used to cramp), with compact spacing between 1000–1100 px.
- **No stray horizontal scroll** from the 3D hero book on 950–1100 px windows (clipped at the body).
- **Hovering the page edges** now shows a chevron + soft shade, so it's obvious where to click to turn.

### Other fixes
- **Map labels de-cluttered.** The label anti-overlap check was accidentally giving each pin its own state, so every place name drew on top of the others in dense regions (Japan, Korea, Thailand…). Labels are now shared-state and skipped when they would collide; pins themselves are unchanged and popups reveal everything.
- **Trip map popups work.** Photos inside a destination popup now open the lightbox, and the dead “Open” button was removed in per-trip view (you're already in the trip).
- **Consistent date ranges** when the `2024-04-06` format is selected, a graceful hero when the library is empty, and a page-number chip that stays readable on scrapbook thumbnails.

---

## What's Inside

| Area | What it does |
| --- | --- |
| **Home** | Library entrance with your stats, recently bound books, favorite memories and a "Surprise me" random-memory button. |
| **My Travels** | Your bookshelf — search, sort, create trips, edit details, export or delete books. Editing one book never affects the others. |
| **Photo Book** | A real page-flip experience (CSS 3D): click the page edges, the arrows or use the keyboard. Cover, title page, polaroid albums, scrapbook pages, journal, route map and stats — all bound into one book. |
| **Photos** | Drag & drop or browse uploads (JPG/PNG/WEBP, multi-select), automatic compression, captions, dates, locations, favorites, lightbox, drag-to-reorder, multi-select batch actions, "use as cover". |
| **Scrapbook** | Free-form canvas editor: drag anything anywhere, resize from the corner dot, rotate from the top dot. Photos in polaroid frames, 40+ travel stickers, washi tape, handwritten text boxes (bundled *Caveat* font), date stamps, 9 paper backgrounds, multiple pages per book. |
| **Journal** | Rich-text journaling with bold/italic/headings/quotes/lists, a mood picker per entry, and autosave while you type. |
| **Travel Map** | A vintage atlas of the world built from real Natural Earth coastlines — pins for every destination, dashed chronological routes, filter chips per trip, popups with photos, and a per-trip zoomed route map. |
| **Memories** | Every dated photo and journal entry across all books on one timeline, grouped by year, with a favorites filter and "On This Day". |
| **Settings** | Your name, light/dark theme (*Night Reading*), 5 accent colors, date format, storage usage, full backup export/import, clear demo data, reset. |

Extra touches: fully responsive (the book becomes a single-page flip on phones), dark theme, offline-first (no CDN, no fonts fetched from the internet — a handwriting font is bundled locally), print-friendly PDF export, and single-photo download.

---

## Exporting Books — EPUB & PDF

Every book can be exported from its page via the **Export** button (or the ⋯ menu on a shelf card).

### EPUB e-book (`.epub` file)

- A real, valid **EPUB 3** e-book: typeset title page, chapters, one photo per page with handwritten captions, full-page scrapbook pages, the journal with drop caps, the route map, and a composed cover.
- Works in **Apple Books**, **Calibre**, **Kobo**, **Google Play Books** and most modern readers. Just download the file and open it with your reader (or drag it into Calibre).
- The bundle embeds the handwriting font, so captions look handwritten on any device.

### PDF photo book

- WanderMemo typesets an A4 portrait photo book and opens your browser's print dialog.
- To get a beautiful PDF, in the print dialog choose:
  1. **Destination → Save as PDF**
  2. **Margins → None**
  3. Enable **Background graphics**
  4. Paper size **A4** (portrait)
- Full-bleed photo pages alternate with framed polaroid pages; scrapbook pages are rendered as high-resolution images.

> Both exports are generated entirely in your browser — no uploads, no server, works offline.

---

## User Guide

### Create a trip
**My Travels → New Trip.** Give it a name, pick a country (the flag and the map pin fill in automatically), set dates and a short description. Your new book opens immediately.

### Add photos
Inside the book, open the **Photos** tab and click *Add photos* — or drag files onto the dropzone. Images are resized (max 1600 px) and compressed before saving. Click any photo for the lightbox (caption, date, location, favorite, download). Use the ⋯ menu to set the book cover or reorder; toggle **Select** for batch favorite/delete.

### Make scrapbook pages
Open the **Scrapbook** tab:
- Click photos, stickers, text presets or tape styles in the right tray to add them.
- **Drag** to move · **corner dot** to resize · **top dot** to rotate · **✕** to delete · double-click text to edit it inline.
- Switch paper backgrounds, add/duplicate/delete/reorder pages in the left column.
- Everything autosaves. Your pages appear in the book between the albums and the journal.

### Write the journal
Open the **Journal** tab and type. The toolbar handles bold, italic, headings, quotes and lists; pick a mood for the entry. Autosave runs about a second after you stop typing.

### Put the trip on the map
Open the **Map** tab and add destinations — pick a country preset or enter a place name with latitude/longitude. Reorder them to shape the dashed route. All trips appear together on the **Map** page of the top navigation.

### Backup (important!)
Your library lives only in this browser profile. **Settings → Restore → Export backup** downloads one JSON file containing every trip and photo. Import it on any other machine (or after clearing browser data) to restore everything.

---

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `←` / `→` | Turn the book page back / forward |
| `←` / `→` | Browse photos in the lightbox |
| `Esc` | Close the lightbox, dialogs or menus |
| `Enter` | Finish editing inline scrapbook text |

---

## Where Is My Data Stored?

- Trip metadata, journals, scrapbook layouts, settings: **localStorage** of this site.
- Photographs (compressed): **IndexedDB** database `wandermemo`.
- Storage is per browser and per origin — nothing syncs anywhere by itself. Use **Export backup** to move between devices, and keep a backup before clearing browser data.
- Nothing is ever sent over the network.

---

## The Demo Library

The first launch shelves **five sample books** — Japan, South Korea, Thailand, Singapore and Genting Highlands (Malaysia) — with photos, journal entries, a ready-made scrapbook page and map pins, so you can try everything immediately.

When you're ready to make it yours: **Settings → Careful pages → Remove demo trips**. Your own books are untouched. (Sample photos are AI-generated artwork, free for any use.)

---

## Browser Support

- **Recommended:** current Chrome, Edge or Firefox on desktop; Chrome or Safari on mobile.
- Everything is standard HTML/CSS/JS — no frameworks, no build tools, no CDNs.
- Mobile switches the book to a one-page flip mode automatically.

---

## Troubleshooting

**"Storage unavailable" / photos don't appear on double-click** — your browser restricts storage on `file://` pages, or you're in a private window. Use the local-server method in [Quick Start](#quick-start).

**Flag emojis show as letters (JP, KR…)** — normal on Windows; the two-letter code is the same country.

**Handwriting font looks different** — WanderMemo bundles *Caveat* locally, so captions and scrapbook handwriting render identically everywhere; if the bundled font can't load, it falls back to your system script font.

**My library is gone** — browser data was cleared, or you're in a different browser. Restore from your last backup JSON (Settings → Import backup).

**"Storage is full" toast** — photos are compressed, but browsers cap storage (typically several GB). Export a backup, then remove some photos.

**EPUB download blocked** — check your browser's download bar/permissions for this site, then click Export again.

---

## Project Structure

```
WanderMemo/
├── index.html                  App shell — open this
├── README.md                   This file
├── Start-WanderMemo.bat        Windows one-click opener
├── start-wandermemo-mac.command macOS one-click opener
├── assets/
│   ├── demo/                   Sample trip photos (AI-generated)
│   └── fonts/Caveat-Regular.woff2   Handwriting font (OFL)
├── css/
│   ├── styles.css              Design system, book, scrapbook, map, UI
│   └── print.css               A4 "Save as PDF" photo-book template
├── docs/screenshots/           Screenshots shown above
└── js/
    ├── util.js                 Helpers, icons, dialogs, toasts, image tools
    ├── store.js                State, localStorage + IndexedDB, demo seed, backup
    ├── world-data.js           Built-in world map (Natural Earth, public domain)
    ├── worldmap.js              Atlas rendering, pins, routes, popups
    ├── book.js                 Page-flip engine + book page builders
    ├── scrapbook.js            Free-form editor + exportable page renderer
    ├── export.js               EPUB writer (pure-JS ZIP), PDF sheets, backups
    └── app.js                  Router, home, shelf, album, journal, memories, settings
```

Everything is readable vanilla JS/CSS — open the files and make it yours.

---

## Credits & License

- **World map:** Natural Earth (public domain), via the world-atlas TopoJSON package, projected to equirectangular coordinates.
- **Handwriting font:** *Caveat* by Impallari Type, SIL Open Font License — bundled locally.
- **Sample trip photos:** AI-generated artwork (created for this project, free for any use).
- WanderMemo itself: free for personal use. Made with care — *collect moments, not things.*
