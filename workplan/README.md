# Workplan — Tornado Trainer

A practice tool for learning Marty Friedman's solo in Megadeth's "Tornado of Souls" (studio version, *Rust in Peace*, 1990).

**Goal:** play the whole solo at full speed without mistakes.

It starts with getting the tablature right (epic 1). The trainer then runs in two places from one codebase: as a plugin inside Logic Pro (built first), and standalone in a browser with its own simple amp, cabinet and microphones (epic 8).

Status of every story and work packet lives in [`../work-progress.html`](../work-progress.html). This folder holds the scope.

## What you asked for, and where it is covered

| Requirement | Stories |
|---|---|
| A very correct tablature of the solo, first | US-01 – US-04, re-checked in US-28 |
| See the solo as guitar tablature | US-09 – US-12 |
| Play at a chosen tempo, slow first, faster when you want | US-13 – US-15 |
| See what you play versus what the tab says | US-16 – US-27 |
| Play the solo at full speed without mistakes (the goal) | US-29 – US-32 |
| Run inside Logic Pro, with your guitar plugins | US-06 – US-08, US-13, US-15 |
| Original Megadeth tuning as the reference | US-10, US-15, US-18 |
| Standalone in a browser, with amp, cabinet and microphones | US-34 – US-41 |

## Assumptions

1. **Tuning:** E standard (E A D G B E), A4 = 440 Hz. This is the tuning of the studio recording. Megadeth tune lower live in later years; that is not the reference here.
2. **Original tempo is not hardcoded.** Published figures disagree (about 162 to 196 BPM depending on the transcriber). The tool reads the tempo map from the tab file, and "100 %" means that tempo.
3. **The tab is sourced online and then verified, not written from memory.** Epic 1 collects several online transcriptions, compares them with each other, and checks the solo against the recording by ear and against video for fingering. You supply the original recording as an audio file.
4. **Private, non-commercial repo that is not distributed.** Downloaded tabs and the working tab are committed under `content/`. Audio files stay out of git only because of their size.
5. **Code work never waits on the tab.** Development and tests use a short self-written lick.
6. **Monophonic detection is enough.** The solo is single-note lines, bends, legato and sweeps. Double stops are judged on either of their notes (see US-23).
7. **Logic Pro 12, Apple Silicon or Intel Mac, Xcode installed.** CMake, Node and pnpm are already on this machine.
8. **The browser version targets Chrome on this Mac**, served from `localhost`. It is a second way to run the trainer, not a replacement for Logic: browser audio has more latency.

## Architecture

Logic Pro owns everything about sound and time: audio engine, your amp plugins, tempo, transport, looping and the backing track. The tool is one Audio Unit effect that listens and displays.

```
Guitar ─▶ Logic channel strip
            ├─ [Tornado Trainer AU]  ◀── host transport (position in beats, tempo, play state, cycle)
            │      │  audio passes through untouched
            │      │
            │      ├─ C++ core: pitch detector ─▶ note segmenter ─▶ note events stamped in beats
            │      │
            │      └─ Web UI (in the plugin window): alphaTab tablature, cursor,
            │                played-vs-tab overlay, pass summary, practice log
            └─ your amp sim and effects (unchanged)
```

### Two hosts, one UI

The UI never talks to Logic or to the browser's audio directly. It talks to a **bridge** with a fixed set of messages: transport in, note events in, files and settings in and out. There are three bridges:

| Bridge | Clock and tempo | Guitar sound | Detector | Built in |
|---|---|---|---|---|
| Logic plugin | Logic | Your Logic plugins | C++ core, native | Epic 2 |
| Mock (development) | Simulated in the page | none | Replayed events | US-08 |
| Browser standalone | alphaTab's player | Built-in amp, cabinet, microphones | Same C++ core as WebAssembly | Epic 8 |

Tab display, matching, scoring, the log and the tempo ladder are written once and run on all three.

Three rules keep it small:

- **Musical time is the only clock.** Everything is compared in beats (PPQ) from the host's playhead. A slower tempo needs no special handling: the same beat positions simply arrive later.
- **The plugin never controls Logic.** An Audio Unit cannot set host tempo or move the cycle. You set tempo and loop in Logic; the plugin follows and reports. In the browser the page has its own tempo and loop controls.
- **C++ hears, TypeScript judges.** C++ only turns audio into note events. Everything that needs the tab (expected notes, matching, scoring) is TypeScript, so it is testable without audio and without Logic.

### Stack

| Part | Choice | Why |
|---|---|---|
| Plugin | JUCE 8, C++20, CMake, Audio Unit effect (`aufx`) | Standard route to a Logic plugin; gives host transport and a WebView editor |
| DSP core | Plain C++ with no JUCE dependency | Unit-testable, reusable in the offline WAV harness and as WebAssembly |
| UI | TypeScript, Vite, inside JUCE's `WebBrowserComponent` | Lets us use alphaTab instead of writing a tab parser and renderer |
| Tablature | alphaTab 1.6 or later | Reads Guitar Pro and MusicXML, renders tab, exposes the note model and on-screen note positions, generates MIDI, has a player for the browser version |
| Browser audio | Web Audio API, AudioWorklet, Emscripten | Amp, cabinet and microphones from standard nodes; the detector core is reused as WebAssembly instead of being rewritten |
| Tests | Catch2 (C++), vitest (TS), `auval` | See the test policy below |

### Alternatives considered

- **Standalone web app synced to Logic by MIDI clock.** Rejected as the Logic integration: looser sync, and the guitar input would have to be opened twice (Logic and the browser).
- **Native tab renderer in JUCE.** Rejected: requires writing a Guitar Pro parser and a tab engraver.
- **Logic's Score Editor in tablature style.** Shows tab from MIDI, but cannot compare it with what you play.

### Main risk and fallback

A web view inside an Audio Unit under Logic is the one unproven piece. The JUCE forum has a thread about WebView failing under AUv2 in an early JUCE 8 build. **US-07 is a spike that settles this before anything is built on it.** If it fails, the fallback is: the plugin serves the same UI on `localhost` and you open it in a browser window. Because of the bridge, the UI code does not change.

Record the outcome of US-07 here:

> **Decision (US-07):** _pending_

## Scoring

One scale for stories and work packets.

| Points | Meaning |
|---|---|
| 1 | Small and well understood |
| 2 | Medium, or small with some uncertainty |
| 3 | Large, or uncertain |

- A story's score is the sum of its packets.
- No story is larger than 3. Anything bigger was split.
- A packet is the smallest piece that can be built, checked and committed on its own.

## Epics

| # | Epic | Stories | Points | File |
|---|---|---|---|---|
| 1 | A correct tablature of the solo | US-01 – US-04 | 11 | [01-correct-tablature.md](01-correct-tablature.md) |
| 2 | Foundation: a plugin in Logic that sees the transport | US-05 – US-08 | 10 | [02-foundation.md](02-foundation.md) |
| 3 | Tab display that follows Logic | US-09 – US-12 | 9 | [03-tablature.md](03-tablature.md) |
| 4 | Logic session: play along at any tempo | US-13 – US-15 | 7 | [04-logic-session.md](04-logic-session.md) |
| 5 | Hearing what you play | US-16 – US-21 | 14 | [05-detection.md](05-detection.md) |
| 6 | Played versus tab | US-22 – US-28 | 17 | [06-comparison.md](06-comparison.md) |
| 7 | Practising up to full speed | US-29 – US-33 | 8 | [07-practice.md](07-practice.md) |
| 8 | Standalone in the browser, with amp, cabinet and microphones | US-34 – US-41 | 20 | [08-browser-standalone.md](08-browser-standalone.md) |
| | **Total** | **41 stories, 82 packets** | **96** | |

Stories are numbered in build order. Each epic leaves something you can use or see:

- After epic 1: a verified tab of the solo, tagged `tab-v1`. You can already practise from it in any tab viewer.
- After epic 2: the plugin sits on your guitar track and shows Logic's position.
- After epic 3: the solo scrolls as tab in time with Logic.
- After epic 4: you can play along at any tempo, with a backing track. The tool is already useful for practice here.
- After epic 5: the plugin shows the notes it hears.
- After epic 6: right and wrong notes light up on the tab, and the tab has had its detector check.
- After epic 7: passes are scored and logged, and the tool tells you when the goal is reached.
- After epic 8: all of the above also runs in a browser, with a built-in guitar tone.

Two things can move:

- Epic 1 is mostly listening and watching by you. Epic 2 is code with no dependency on the tab, so the two can run side by side.
- Epic 8 does not have to wait until the end. Its tone and transport stories (US-34 to US-36, US-39 to US-41) need only epic 3.

## Test policy

Enough to trust the parts that are easy to get wrong, and no more.

| What | How | Why |
|---|---|---|
| Tab comparison tool | Node test on two small hand-written tabs (US-02) | A wrong diff would hide tab errors |
| Pitch detector, note segmenter | Catch2 on synthesized audio | Pure maths, many edge cases, awkward to debug inside Logic |
| Position mapping, expected notes, matcher, pass and ladder rules | vitest on a self-written fixture lick | Pure functions that decide what counts as a mistake |
| Detector and matcher together | One end-to-end test through a golden file (US-27) | Catches drift between the C++ and TypeScript sides |
| WebAssembly detector | Same golden file, run in Node (US-37) | Proves the browser hears what the plugin hears |
| Amp drive curve | vitest on the pure function | The one piece of amp maths that can be wrong without being audible at once |
| Plugin validity | `auval` | Logic refuses plugins that fail it |
| UI rendering, Logic behaviour | Manual check listed in the story | Automating a DAW and a web view costs more than it saves |

Not tested: JUCE and alphaTab themselves, layout and styling, file dialogs, the sound of the amp chain (judged by ear).

`make test` runs every automated test. There is no CI; this is a private single-user repo.

## Definition of done, per packet

1. The code is written and `make test` passes. For packets without code (listening, collecting, documenting), the story's acceptance points are met.
2. Any manual check named in the story has been done.
3. The packet's status is changed in `work-progress.html`.
4. One commit, with the packet ID in the message.

## Repo layout (target)

```
content/         working tab and TAB-NOTES.md, sources/ (downloaded tabs), ir/ (cabinet impulse responses);
                 audio and stems/ are git-ignored
plugin/          JUCE Audio Unit
  core/          DSP with no JUCE dependency: pitch detector, segmenter
  tests/         Catch2
ui/              TypeScript app: bridge, tab, compare, practice, amp (browser only)
tools/           tab-diff, tab2midi, detect-wav, tab-check
fixtures/        lick.alphatex, golden note events
docs/            logic-setup.md, browser-setup.md
workplan/        this folder
work-progress.html
```

## Sources

- Tuning: [Ultimate Guitar tab listing](https://pt.ultimate-guitar.com/tab/megadeth/tornado-of-souls-tabs-163646), [Wikipedia: Tornado of Souls](https://en.wikipedia.com/wiki/Tornado_of_Souls)
- alphaTab external time sync (release 1.6): [Audio & Video Sync guide](https://alphatab.net/docs/guides/audio-video-sync), [PlayerMode reference](https://alphatab.net/docs/reference/types/playermode/)
- WebView risk: [JUCE forum: WebView not working under AUv2](https://forum.juce.com/t/juce8-webview-not-working-under-auv2/61415)
- Logic tempo following: [Apple: Flex & Follow setting for audio regions](https://help.apple.com/logicpro/mac/10.4/en.lproj/lgcpb7abb9cc.html)
