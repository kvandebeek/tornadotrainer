# Epic 3 — Tab display that follows Logic

9 points. Ends with the solo shown as tab in the plugin, with a cursor that moves with Logic's playhead and a highlighted loop.

---

## US-09 — I can load the tab file and see it as tablature · 3 pts

*As a guitarist, I want to open my tab file in the plugin, so that I can read the solo as tablature.*

**Acceptance**
- A Guitar Pro or MusicXML file chosen in the plugin renders as tab (string lines and fret numbers, with bends, slides and legato marks).
- Reopen the last valid file with the project. Offer to locate a moved file. A corrupt or unsupported import preserves the currently loaded score. If the file changed on disk, recheck track and range before scoring against the new version.
- The self-written fixture lick renders in the browser dev mode.
- Manual check with the local reference from epic 1 against the tab editor. Record which techniques survive import. Flag missing fingering data that prevents a reliable tab display.

| ID | Work packet | Pts |
|---|---|---|
| US-09.1 | Render from bytes with bundled alphaTab assets. Write an original `fixtures/lick.alphatex` covering legato, a slide, bend and release, repeated notes and a tie. Use small separate cases for polyphony and unusual bar structures. | 1 |
| US-09.2 | Native chooser and file restore. Pass validated bytes to the UI, store the path in plugin state and identify the loaded revision by its file fingerprint. Test cancellation, bad input and relinking. | 2 |

---

## US-10 — I can pick the lead guitar track and the solo's bars · 2 pts

*As a guitarist, I want to choose Marty's track and the bars of the solo, so that only the solo is shown and judged.*

**Acceptance**
- Choose a lead track from the file and remember the choice per revision. Empty or percussion-only tracks explain why scoring is unavailable.
- If the chosen track is not in E standard with no capo, a warning names the tuning found. E standard at A4 = 440 Hz is the reference.
- Set an inclusive first and last bar. Reject reversed or out-of-range values. For a repeated passage identify the intended playback occurrence. Display the selected range and save it as the full solo, separately from any temporary practice loop.

| ID | Work packet | Pts |
|---|---|---|
| US-10.1 | Track selector, persisted. Tuning check against E2 A2 D3 G3 B3 E4, capo 0, with a visible warning. vitest for the tuning check. | 1 |
| US-10.2 | Persist and validate solo boundaries and the selected occurrence. Test one bar, reversed bounds, missing track and repeated bars. | 1 |

---

## US-11 — The tab follows Logic's playhead · 3 pts

*As a guitarist, I want a cursor on the tab that moves with Logic, so that I can read along while I play.*

**Acceptance**
- The cursor is on the right note at any tempo, after a jump, and after a stop and restart.
- Set the Logic downbeat corresponding to the tab’s first full bar. Allow a lead-in and a pickup. Before and after the selected range the cursor remains outside the tab.
- The view scrolls so the cursor stays visible. Stop interpolation at a stop, seek or wrap. Use the same playback map for the cursor, MIDI export (US-13) and expected notes (US-22).

| ID | Work packet | Pts |
|---|---|---|
| US-11.1 | Map host quarter notes to playback ticks with a downbeat offset. Test a lead-in, pickup, meter and tempo changes, alternate endings and two visits to one written bar. | 1 |
| US-11.2 | Drive a silent cursor from the mapped tick and alphaTab’s rendered bounds. Interpolate only for display. Verify scrolling in Logic with player audio disabled. | 2 |

---

## US-12 — I see the section I am looping · 1 pt

*As a guitarist, I want the bars inside Logic's cycle highlighted, so that I can see which phrase I am drilling.*

**Acceptance**
- Highlight the intersection of Logic’s cycle with the selected solo, using the same `[start, end)` ticks as US-29. Clear it when the cycle is off or outside the solo.
- On wrap, jump cleanly to the new position. Verify a one-bar cycle and a cycle ending exactly at the next attack.

| ID | Work packet | Pts |
|---|---|---|
| US-12.1 | Highlight the cycle range on the tab and handle the wrap in the cursor extrapolation. | 1 |
