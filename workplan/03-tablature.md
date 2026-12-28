# Epic 3 — Tab display that follows Logic

9 points. Ends with the solo shown as tab in the plugin, with a cursor that moves with Logic's playhead and a highlighted loop.

---

## US-09 — I can load the tab file and see it as tablature · 3 pts

*As a guitarist, I want to open my tab file in the plugin, so that I can read the solo as tablature.*

**Acceptance**
- A Guitar Pro or MusicXML file chosen in the plugin renders as tab (string lines and fret numbers, with bends, slides and legato marks).
- The file reloads automatically when the Logic project is reopened.
- The self-written fixture lick renders in the browser dev mode.
- Manual check: the working tab from epic 1 loads and the solo looks the same as in the tab editor.

| ID | Work packet | Pts |
|---|---|---|
| US-09.1 | Add alphaTab to the UI and render a score from bytes. Write the fixture `fixtures/lick.alphatex`: a few bars with a hammer-on, a pull-off, a slide, a full-tone bend, a repeated note and a tie. Fonts and other alphaTab assets are served from the bundle. Disable alphaTab's workers and its own audio player if the web view does not allow them. | 1 |
| US-09.2 | "Open tab…" button with a native file chooser. C++ reads the file and passes the bytes to the UI. The path is stored in the plugin state. | 2 |

---

## US-10 — I can pick the lead guitar track and the solo's bars · 2 pts

*As a guitarist, I want to choose Marty's track and the bars of the solo, so that only the solo is shown and judged.*

**Acceptance**
- A track list from the file; the choice is remembered.
- If the chosen track is not in E standard with no capo, a warning names the tuning found. E standard at A4 = 440 Hz is the reference.
- Start bar and end bar are settable; only that range is displayed.

| ID | Work packet | Pts |
|---|---|---|
| US-10.1 | Track selector, persisted. Tuning check against E2 A2 D3 G3 B3 E4, capo 0, with a visible warning. vitest for the tuning check. | 1 |
| US-10.2 | Solo range setting (start bar, end bar), persisted. The tab renders only that range. | 1 |

---

## US-11 — The tab follows Logic's playhead · 3 pts

*As a guitarist, I want a cursor on the tab that moves with Logic, so that I can read along while I play.*

**Acceptance**
- The cursor is on the right note at any tempo, after a jump, and after a stop and restart.
- A setting "tab bar 1 = Logic bar N" covers projects with a count-in or lead-in.
- The view scrolls by itself so the cursor stays visible. Movement looks smooth.

| ID | Work packet | Pts |
|---|---|---|
| US-11.1 | Pure function from host position in quarter notes to alphaTab tick (960 ticks per quarter note), including the bar offset. vitest: start, mid-bar, offset applied, positions before and after the solo range. | 1 |
| US-11.2 | Drive the cursor from the host position. Prefer setting alphaTab's tick position directly; alphaTab's external-media mode is the alternative. Extrapolate between transport messages using the current tempo so the cursor does not step. Auto-scroll. | 2 |

---

## US-12 — I see the section I am looping · 1 pt

*As a guitarist, I want the bars inside Logic's cycle highlighted, so that I can see which phrase I am drilling.*

**Acceptance**
- With cycle on, the cycle range is highlighted on the tab. With cycle off, there is no highlight.
- When the playhead wraps to the cycle start, the cursor jumps there cleanly.

| ID | Work packet | Pts |
|---|---|---|
| US-12.1 | Highlight the cycle range on the tab and handle the wrap in the cursor extrapolation. | 1 |
