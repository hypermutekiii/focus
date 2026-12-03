# Focus — Minimalist Pomodoro & Flow Timer

A calm, minimalist focus timer crafted with plain HTML, CSS, SVG, Web Audio API, and vanilla JavaScript. Zero frameworks, zero tracking, and **100% offline capable** — run it straight from disk (`file://`) or install it as a standalone Windows desktop app (PWA).

---

## Option 1: Run Locally from Disk (`file://`)

1. Open the `c:\My_flocusapp` folder.
2. Double-click `index.html` to open it in **Microsoft Edge** (or any modern Chromium browser).
3. Press **F** anytime for fullscreen focus mode.

*(Note: When opened via `file://`, service worker caching is safely skipped to avoid browser console warnings—all app features still work completely offline.)*

---

## Option 2: Host Free & Install as a Windows Desktop App (PWA)

Hosting the folder over HTTPS lets Microsoft Edge install **Focus** as a standalone Windows window with its own app icon, Taskbar pin, Start Menu shortcut, and offline service worker cache (`sw.js`).

### A. Host Free with Netlify Drop (Fastest — 30 Seconds)
1. Go to `https://app.netlify.com/drop` in your browser.
2. Drag and drop the entire `c:\My_flocusapp` folder onto the upload zone.
3. Open your generated `https://<your-site>.netlify.app` URL in **Microsoft Edge**.

### B. Host Free with GitHub Pages
1. Create a repository on GitHub and push all files from `c:\My_flocusapp` (make sure `index.html`, `manifest.json`, `sw.js`, `icon-192.png`, `icon-512.png`, `icon.svg`, and the `fonts/` folder are at the repository root or selected folder).
2. Go to **Settings → Pages** in your GitHub repository.
3. Under **Build and deployment**, select **Deploy from a branch** (`main` / `/(root)`) and click **Save**.
4. Open your `https://<username>.github.io/<repo>/` URL in **Microsoft Edge**.

### C. Install as a Standalone Windows App in Microsoft Edge
1. Open your hosted HTTPS link in **Microsoft Edge**.
2. Click the **App available / Install Focus** icon on the right side of the address bar (or open **`⋯` → Apps → Install this site as an app**).
3. Click **Install** — Microsoft Edge will launch Focus in a clean borderless desktop window and prompt you to pin it to your **Taskbar**, **Start Menu**, or **Desktop**.
4. After the first load, `sw.js` pre-caches all styles, scripts, icons, and all 12 offline fonts so the desktop app works even with Wi-Fi turned off.

> **Moving data between `file://` and the installed PWA:** Open **Garden → Export Backup** in your local `index.html` to save a `.json` file (containing all settings, streak stats, 7-day chart minutes, tasks, scratchpad, sounds, and trees), then open your installed PWA and choose **Import Backup**.

---

## Features

- **4 Timer Modes:** Focus (`35m`), Short break (`5m`), Long break (`15m`), and **Flow** (open-ended count-up stopwatch with *Finish Flow*), plus estimated finish time calculation.
- **6 Live Timer Styles & 13 Offline Fonts:** Default, Flip Clock, Progress Bar, Circular Gauge, Dot Matrix, and Concentric Pie — switches seamlessly while running. The default font is **Storybook** (Fraunces, soft).
- **Focus Garden & 7-Day Chart:** Multi-species trees (Oak, Pine, Sakura, Bonsai) with custom memory tags, individual tree deletion, optional **Strict Mode** (withers tree on early reset after 2+ min), garden reset, and a 7-day focus minutes bar chart.
- **Study Log & Subject Purpose Chips:** Completed Focus and Flow sessions are recorded offline with `Today` / `7 Days` / `All` filters, time-by-subject summary pills, inline editable titles, and clickable quick-select subject chips beneath the focus input.
- **Relaxation & Focus Utilities:**
  - Single-line focus task input (auto-fills new Garden tree tags)
  - Floating **Quick Scratchpad** saved automatically
  - Personalized **Good morning/afternoon/evening** greeting with live clock & **50 curated offline focus quotes**
  - **Zen Auto-Hide UI** (fades peripheral controls after 5s idle while running)
  - **Break Breathing Guide** (`4s Inhale · 4s Hold · 6s Exhale`)
- **Storybook look (UI v3):** a hand-painted, anime-inspired style. Every picture is original and drawn by code, with no characters or scenes taken from any film.
  - **Paper and ink interface:** cream paper panels on bright scenes and dark ink panels at night. **Settings → Appearance → Interface** sets `Auto` (follows the scene), `Paper` or `Ink`.
  - **5 mood themes** painted to match the scenes: Meadow, Sky, Harbour, Moss, Lantern.
  - Fraunces and Nunito interface fonts with Vietnamese glyphs, all stored offline in `fonts/`.
  - Calm motion: short fades, a 1px press on buttons, no bounce or glow. Reduced-motion settings are respected.
- **Spaces & Living Scenes:**
  - 10 **Living Scenes** drawn live on canvas, with no image files.
    - Storybook scenes:
      - **Summer Hill:** towering clouds, a lone tree, wind rolling through the grass.
      - **Harbour Town:** red roofs above a calm bay, boats and gulls.
      - **Mossy Forest:** sunbeams, ferns, a bright stream.
      - **Paddy Fields:** rice terraces at dusk, fireflies.
      - **Rainy Window:** a desk lamp, tea, drops sliding down the glass.
    - Night scenes: Midnight Peaks, Northern Lights, Golden Lake, Lo-fi City, Cloud Sea.
  - **Spaces**: one tap sets a scene + weather overlay + mood theme + sound mix (Summer Hill, Harbour Town, Mossy Forest, Paddy Fields, Rainy Window)
  - Big time-of-day greeting on tall screens, dock tooltips with shortcuts, pomodoro cycle dots, play/pause button, a burst of leaves and petals when a session ends
- **Offline Audio & Visuals:**
  - Procedural Web Audio **Sound Mixer** with 10 tiles: Rain, Thunder, Ocean, Stream, Wind, Birds, Wind chime, Summer insects, Fireplace, Brown noise
  - **4 Synthesized Alarm Chimes** (Zen bowl, Soft marimba, Warm chord, Classic bell) with live preview
  - HTML5 Canvas **Weather Overlays** (`None`, `Rain`, `Snow`, `Fireflies`, `Sakura petals`, `Drifting leaves`)
  - Drag & drop custom background wallpapers stored in IndexedDB, plus **Settings → Reset background** to restore defaults.
- **Updating from UI v2:** the first time it opens, the app moves you onto Summer Hill and the Storybook font. Your timer lengths, garden, study log and any background image you uploaded stay as they were. An earlier theme you picked carries over to the closest new one. The previous files are kept in `_backup_ui_v2_2026-12-04/`.

---

## Keyboard Shortcuts

*(Automatically disabled while typing in any input/textarea or when holding `Ctrl` / `Cmd` / `Alt`.)*

| Key | Action |
|---|---|
| `Space` | Start / Pause |
| `R` | Reset current timer |
| `1` – `4` | Switch mode (Focus / Short / Long / Flow) |
| `F` | Toggle Fullscreen |
| `G` | Toggle Garden panel |
| `H` | Toggle Study Log panel |
| `S` | Toggle Settings panel |
| `B` | Toggle Spaces & Scenes panel |
| `N` | Toggle Quick Scratchpad |
| `A` | Toggle Sound Mixer |
| `Esc` | Close open panels / blur input |
