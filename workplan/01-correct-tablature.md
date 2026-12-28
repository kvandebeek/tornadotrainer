# Epic 1 — A correct tablature of the solo

11 points. The result is a playable local reference, `tab-v1`, with a record of what has been checked and where uncertainty remains. A disputed bar deserves attention before a trainer starts scoring against it.

You supply the tab files, recording and any video used for review. Work only from that material. Keep the sources, working copies, exports and `content/TAB-NOTES.md` under the ignored `content/` folder. The public tracker records progress. The reference versions are local snapshots.

US-03 and US-04 need you to listen and check fingerings. If material is missing, record the missing check and keep it open. The software work can proceed on original fixtures. US-28 adds a detector check once the matcher exists.

---

## US-01 — I can identify the working tab and its sources · 2 pts

*As a guitarist, I want to know which version I am practising and what evidence supports it.*

**Acceptance**
- Inventory the supplied Guitar Pro, MusicXML or print files in `content/sources/`. Aim for three independent transcriptions. Count identical exports once and mark uncertain provenance.
- For print editions, preserve the PDF, convert the chosen part locally, and verify bar lengths, string positions, ties, grace notes and technique symbols on reimport. Track any assumptions in the local notes.
- For each source, record its origin, version, lead track, tuning, capo, solo bar range, meter and tempo changes. Note any missing backing parts.
- Choose the most complete base and keep a separate working copy. Record why it was chosen and which checks remain possible. A single source is enough to start listening, but leaves the independent comparison open.

| ID | Work packet | Pts |
|---|---|---|
| US-01.1 | Inventory the supplied files and their provenance in `content/TAB-NOTES.md`. | 1 |
| US-01.2 | Identify the lead part and range in each source. Check the structure, choose the base and save a working copy. | 1 |

---

## US-02 — The sources are compared with each other · 3 pts

*As a guitarist, I want to know where transcriptions disagree so I can listen closely to those bars first.*

**Acceptance**
- `tools/tab-diff <file>:<track>:<bars> <file>:<track>:<bars> …` compares at least two independent local sources. Align the selected passages by musical position, allowing different bar numbers.
- Separate pitch and rhythm differences from alternate fingerings of the same pitch. Flag an unaligned pickup, missing bar or incompatible repeat structure before it can shift every following comparison.
- List disputed and unaligned bars in the local notes. Agreement alone does not settle a dispute.

| ID | Work packet | Pts |
|---|---|---|
| US-02.1 | Node script with alphaTab. Test identical passages at different bar offsets, a pitch change, a rhythm change, an alternate fingering and a missing bar using original alphaTex fixtures. | 2 |
| US-02.2 | Run the comparison on the supplied sources and record disputes by category. | 1 |

---

## US-03 — The tab is checked by ear against the recording · 3 pts

*As a guitarist, I want to check every bar against my recording so I can trust the reference pitches and rhythms.*

**Acceptance**
- Loop one or two bars of the supplied recording in Logic at half speed or slower, preserving pitch. Check disputed bars first, then cover the entire selected range.
- For each bar, record agreement, a correction supported by the supplied material, or an unresolved question with a reason and listening position. Keep gaps explicit.
- Keep the original file intact. Reopen the working copy and check the affected passages after editing.

| ID | Work packet | Pts |
|---|---|---|
| US-03.1 | Listen at half speed and log the outcome for each bar in the local notes. | 2 |
| US-03.2 | Apply supported corrections to the local working copy and verify them on replay. | 1 |

---

## US-04 — I can see which fingerings and techniques are verified · 3 pts

*As a guitarist, I want to distinguish observed fingerings from plausible alternatives before building speed.*

**Acceptance**
- Compare string, fret, bends including pre-bends and releases, slides, vibrato and articulation with the supplied video where visible. Record any differences between the performance and the audio reference.
- Record a recommended fretting finger per note where known. Prefer a verified choice, then a supplied fingering, then a manually reviewed suggestion for the phrase. Label the source and uncertainty separately. Use 1 for index, 2 for middle, 3 for ring and 4 for little. Keep open strings and unknown choices distinct.
- Mark obscured passages and choices inferred from pitch alone as uncertain. Keep a reason for every unresolved bar.
- Check the complete range at full speed. Save the working file and notes together under `content/versions/tab-v1/`. Record a file fingerprint, track and range so US-28 can reproduce the review and US-30 can separate practice histories.

| ID | Work packet | Pts |
|---|---|---|
| US-04.1 | Check positions and technique phrase by phrase. Record the suggested fingers and their evidence in the local reference, tied to the revision, track and note. | 2 |
| US-04.2 | Review the range at full speed, list open questions and reopen the saved local `tab-v1` snapshot. | 1 |
