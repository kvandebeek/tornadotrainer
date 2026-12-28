# Epic 1 — A correct tablature of the solo

11 points. Ends with a tab of the solo in the repo, tagged `tab-v1`, that has been checked three ways: several online transcriptions against each other, by ear against the recording at half speed, and against video of Friedman's hands.

This comes first because everything else judges your playing against this file. If the tab is wrong, the tool teaches the wrong notes and marks the right ones as mistakes.

The tab is not written from memory by the implementing agent; that would be the least reliable source of all. It comes from online transcriptions, which vary in quality, so correctness comes from independent checks with every correction written down. No transcription can be certified perfect: bars that stay uncertain are listed, not hidden.

A fourth check, by the detector on the isolated lead guitar, follows in US-28 once the detector and matcher exist.

This epic needs no part of the trainer. It uses Logic for slowing the recording and a tab editor for viewing and correcting (TuxGuitar is free and reads and writes Guitar Pro files; Guitar Pro works too).

**Needs you:** the listening in US-03 and the watching in US-04.

---

## US-01 — Source tabs from online are in the repo · 2 pts

*As a guitarist, I want several transcriptions collected, so that no single transcriber's mistakes end up in what I learn.*

**Acceptance**
- `content/sources/` holds at least three independent transcriptions of the full song as Guitar Pro or MusicXML files, from online tab sites (for example Songsterr and Ultimate Guitar's Guitar Pro tabs). "Independent" means not copies of each other: different authors, or visibly different content.
- `content/TAB-NOTES.md` lists each file with its URL, author or version, and rating if the site gives one.
- One file is chosen as the base and saved as the working tab in `content/`. It has the lead guitar track for the solo, E standard tuning, and the full song with all instruments (needed later for the backing track in US-13).
- The solo's start and end bars, in each source, are written in `content/TAB-NOTES.md`.

| ID | Work packet | Pts |
|---|---|---|
| US-01.1 | Collect three or more independent transcriptions into `content/sources/`. Record their origin in `content/TAB-NOTES.md`. | 1 |
| US-01.2 | Choose the base file: most complete, best rated, bends and slides notated. Check track, tuning, time signatures and tempo map. Save the working tab and record the solo's bar range for every source. | 1 |

---

## US-02 — The sources are compared with each other · 3 pts

*As a guitarist, I want to know exactly where the transcriptions disagree, so that the listening effort goes where the doubt is.*

Where all sources agree, the tab is probably right. Where they differ, at least one is wrong.

**Acceptance**
- `tools/tab-diff <file>:<track>:<bars> <file>:<track>:<bars> …` prints, per bar of the solo, where the files differ in pitch, in rhythm, or in string and fret for the same pitch. Each file gets its own bar range, because sources number bars differently.
- The list of disputed bars is in `content/TAB-NOTES.md`.

| ID | Work packet | Pts |
|---|---|---|
| US-02.1 | `tools/tab-diff`: a Node script using alphaTab to read the files, extract the notes of the given track and bars, and report differences per bar. Tested with Node's built-in test runner on two small hand-written alphaTex snippets that differ in one pitch, one rhythm and one fingering. | 2 |
| US-02.2 | Run it on the sources. Write the disputed bars into `content/TAB-NOTES.md`, split into pitch or rhythm disputes and fingering-only disputes. | 1 |

---

## US-03 — The tab is checked by ear against the recording · 3 pts

*As a guitarist, I want every bar of the solo compared with the record at half speed, so that pitches and rhythms are what Friedman actually played.*

**Acceptance**
- The original recording is in a Logic project, slowed to 50 % or less at original pitch (Varispeed, Speed Only), looped one or two bars at a time.
- Disputed bars are settled first: for each, the version that matches the record is chosen, or a new one is written.
- Then every bar of the solo is listened to and marked "agrees" or "differs" in `content/TAB-NOTES.md`. Each difference is logged with the bar, what the tab said and what is heard.
- All corrections are in the working tab and visible in git history.

| ID | Work packet | Pts |
|---|---|---|
| US-03.1 | Listening pass at half speed with the tab open beside Logic: disputed bars first, then every bar. Log every difference in pitch or rhythm. | 2 |
| US-03.2 | Apply the corrections to the working tab in a tab editor. Commit with the bar numbers in the message. | 1 |

---

## US-04 — Fingering and technique match how Friedman plays it · 3 pts

*As a guitarist, I want the strings, positions, bends and slides to be his, so that I learn the solo the way it is actually played and it becomes playable at full speed.*

Audio shows which pitch was played, not on which string. Positions and technique can only be checked by eye.

**Acceptance**
- String and fret choices, bend types and amounts (including pre-bends and releases), slides, vibrato, and picked versus legato notes are compared with video of Friedman playing the solo, and corrected where they differ. The fingering-only disputes from US-02 are settled here.
- Where no video shows a passage clearly, the fingering most sources agree on is kept and the bar is listed as uncertain.
- The final tab is tagged `tab-v1` in git.
- `content/TAB-NOTES.md` lists the bars that remain uncertain, with the reason.

| ID | Work packet | Pts |
|---|---|---|
| US-04.1 | Compare positions and technique with video and the sources, phrase by phrase. Correct the working tab. | 2 |
| US-04.2 | Final read-through of the whole solo against the recording at full speed, list remaining uncertain bars, tag `tab-v1`. | 1 |
