# Workplan — Tornado Trainer

A practice tool for learning Marty Friedman's solo in Megadeth's "Tornado of Souls" (studio version, *Rust in Peace*, 1990).

**Goal** — Play the whole solo at full speed without mistakes. US-32 defines the parts the trainer can verify.

It starts with getting the tablature right (epic 1). The trainer then runs in two places from one codebase: as a plugin inside Logic Pro (built first), and standalone in a browser with its own simple amp, cabinet and microphones (epic 8).

Track packet status in [work-progress.html](../work-progress.html). The [GitHub project review](related-projects.md) links the design decisions to upstream code and tests. See [build instructions](../docs/build.md) and [Logic setup](../docs/logic-setup.md) for what runs today.

## What you asked for, and where it is covered

| Requirement | Stories |
|---|---|
| Check a supplied reference tab before relying on its scores | US-01 – US-04, re-checked in US-28 |
| See the solo as guitar tablature | US-09 – US-12 |
| See where to put the current and next fretting finger | US-04, US-22, US-33 |
| Play at a chosen tempo, slow first, faster when you want | US-13 – US-15 |
| See what you play versus what the tab says | US-16 – US-27 |
| Play the solo at full speed without mistakes (the goal) | US-29 – US-32 |
| Run inside Logic Pro, with your guitar plugins | US-06 – US-08, US-13, US-15 |
| Original Megadeth tuning as the reference | US-10, US-15, US-18 |
| Standalone in a browser, with amp, cabinet and microphones | US-34 – US-41 |

## Assumptions

1. **Reference tuning** is E standard with no capo, initially A4 = 440 Hz. Check the supplied score and measure the recording offset in US-15.
2. **Full speed** means 100 % of the reference tempo map at each position. Resolve missing tempo information before awarding speed credit.
3. **You supply the practice material.** Epic 1 compares local transcriptions and records the evidence from listening and fingering checks.
4. **This repo is public.** Keep scores, recordings, exports and review notes under ignored `content/`. Local evaluation takes belong under ignored `fixtures/takes/`. Use original fixtures for public tests.
5. **Software work can start immediately.** Development and tests use short original examples.
6. **Detection is monophonic.** Either pitch can satisfy a double stop. Feedback cannot verify a particular string, fret or picking hand. The summary identifies targets with limited checks.
7. **Logic Pro 12 on Mac** is the first target. Check Xcode, CMake, Node and pnpm in US-05. US-28 accepts a supplied isolated stem where Stem Splitter is unavailable.
8. **Chrome on this Mac** is the standalone target, served on `localhost`. Measure latency separately for each host and audio setup.

## Architecture

Logic Pro owns everything about sound and time: audio engine, your amp plugins, tempo, transport, looping and the backing track. The tool is one Audio Unit effect that listens and displays.

```
Guitar ─▶ Logic channel strip
            ├─ [Tornado Trainer AU]  ◀── host transport (position in beats, tempo, play state, cycle)
            │      │  audio passes through untouched
            │      │
            │      ├─ C++ core: pitch detector ─▶ note segmenter ─▶ events stamped in samples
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

### Shared rules for the two hosts

- **Use a single playback map.** Bar labels are one-based and the selected last bar is included. Internally use `[start, end)` in playback ticks, with a separate occurrence for each repeat. A host quarter note maps to [960 alphaTab ticks](https://github.com/CoderLine/alphaTab/blob/38f347e625227844fa2bc74741559a2a61dafe0d/packages/alphatab/src/midi/MidiUtils.ts#L8). Use actual tempo segments to convert between musical position and elapsed milliseconds.
- **Logic owns its transport.** The player sets tempo and cycle in Logic. The browser has its own controls. Both bridges signal play, stop, seek and loop wraps explicitly.
- **Capture first, judge later.** The C++ core reports attacks, pitch movement and duration in samples. Each host maps sample time to the musical timeline. TypeScript matches events against the tab and scores passes. UI refresh timing never determines a hit.

### Stack

| Part | Choice | Why |
|---|---|---|
| Plugin | JUCE 8, C++20, CMake, Audio Unit effect (`aufx`) | Standard route to a Logic plugin; gives host transport and a WebView editor |
| DSP core | Plain C++ with no JUCE dependency | Unit-testable, reusable in the offline WAV harness and as WebAssembly |
| UI | TypeScript, Vite, inside JUCE's `WebBrowserComponent` | Lets us use alphaTab instead of writing a tab parser and renderer |
| Tablature | Pinned alphaTab version (1.6 or later) | Reads Guitar Pro and MusicXML, renders tab, exposes the note model and on-screen note positions, generates MIDI, has a player for the browser version |
| Browser audio | Web Audio API, AudioWorklet, Emscripten | Amp, cabinet and microphones from standard nodes; the detector core is reused as WebAssembly instead of being rewritten |
| Tests | Catch2 (C++), vitest (TS), `auval` | See the test policy below |

### Alternatives considered

- **Standalone web app synced to Logic by MIDI clock.** Rejected as the Logic integration: looser sync, and the guitar input would have to be opened twice (Logic and the browser).
- **Native tab renderer in JUCE.** Rejected: requires writing a Guitar Pro parser and a tab engraver.
- **Logic's Score Editor in tablature style.** Shows tab from MIDI, but cannot compare it with what you play.

### Main risk and fallback

US-07 checks the embedded web view under Logic before the tab UI depends on it. If that fails, the plugin serves the same UI over loopback for a browser window. Logic still owns the transport and audio in this fallback. Epic 8 is the independent browser host.

Record the outcome of US-07 here:

> **US-07 decision, 2026-12-28** — Keep the embedded WebView. Logic Pro 12.0 on macOS 27.2.1 (Apple silicon, JUCE 8.0.18-security) loaded the local exercise with the servers stopped, displayed two inserts and reopened the project. During playback the editor received quarter notes, tempo, meter, playing state and cycle bounds. The installed Cocoa harness independently checked two clocks, two input pitches and five reopenings. Bar numbers can be approximate. See [test results and remaining checks](../docs/logic-setup.md).

## Story estimates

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
| 7 | Practising up to full speed | US-29 – US-33 | 10 | [07-practice.md](07-practice.md) |
| 8 | Standalone in the browser, with amp, cabinet and microphones | US-34 – US-41 | 20 | [08-browser-standalone.md](08-browser-standalone.md) |
| | **Total** | **41 stories, 83 packets** | **98** | |

Stories are numbered in build order. Each epic leaves something you can use or see:

- Epic 1 leaves a local `tab-v1` reference and a record of unresolved bars.
- After epic 2: the plugin sits on your guitar track and shows Logic's position.
- After epic 3: the solo scrolls as tab in time with Logic.
- After epic 4: you can play along at any tempo, with a backing track. The tool is already useful for practice here.
- After epic 5: the plugin shows the notes it hears.
- After epic 6: right and wrong notes light up on the tab, and the tab has had its detector check.
- Epic 7 adds the practice log, tempo ladder and a [visual guide to fretting](../design/README.md).
- Epic 8 adds standalone practice with synthesised backing and a built-in guitar tone.

Two things can move:

- Epic 1 and epic 2 can run together. US-02 runs its own Node tests until the US-05 test target includes them. US-09 can be exercised on fixtures while the final reference check remains pending.
- After epic 3 work can begin on the browser’s display, backing and input. Scoring and history still require the shared features in epics 5–7. See [epic 8](08-browser-standalone.md) for the dependencies.

## Test policy

Enough to trust the parts that are easy to get wrong, and no more.

| What | How | Why |
|---|---|---|
| Tab comparison tool | Node test on two small hand-written tabs (US-02) | A wrong diff would hide tab errors |
| Pitch detector, note segmenter | Catch2 on synthesized audio | Pure maths, many edge cases, awkward to debug inside Logic |
| Position mapping, expected notes, matcher, pass and ladder rules | vitest on a self-written fixture lick | Pure functions that decide what counts as a mistake |
| Detector and matcher together | Compare fresh native output to reviewed events and run it through the matcher at two speeds (US-27) | Prevents a stale test file from hiding changes |
| WebAssembly detector | Replay identical input in Node (US-37), then check the AudioWorklet clock in Chrome (US-38) | Separates detector differences from browser timing errors |
| Browser audio | Test capture errors, drive curve and cabinet loading with synthetic inputs | Exercises failure paths without hardware |
| Plugin validity | `auval` | Logic refuses plugins that fail it |
| UI rendering, Logic behaviour | Manual check listed in the story | Automating a DAW and a web view costs more than it saves |

Test the integration with JUCE and alphaTab. Judge readability, guitar tone and responsiveness on the target setup. Record the platform and result of each manual check. Missing hardware or private takes leave those checks pending.

From US-05, `make test` runs the automated suite locally. Real takes are optional for that suite and required for US-21. Keep synthetic and real results separate.

## Definition of done, per packet

1. Meet the packet’s acceptance criteria. For code, run its tests and `make test` once available.
2. Any manual check named in the story has been done.
3. The packet's status is changed in `work-progress.html`.
4. Commit the packet ID and the tracker change with the work. For local-only checks, commit just the status and any non-sensitive findings.

## Repo layout (target)

```
content/         ignored local scores, sources, audio, stems, MIDI, IRs, versions and TAB-NOTES.md
plugin/          JUCE Audio Unit
  core/          DSP with no JUCE dependency: pitch detector, segmenter
  tests/         Catch2
ui/              TypeScript app: bridge, tab, compare, practice, amp (browser only)
tools/           tab-diff, tab2midi, detect-wav, tab-check
fixtures/        original lick.alphatex and reviewed events, with local takes/ ignored
docs/            logic-setup.md, browser-setup.md
workplan/        this folder
work-progress.html
```

## Sources

- [Related projects and source-level examples](related-projects.md)
- [JUCE playhead fields](https://docs.juce.com/master/classjuce_1_1AudioPlayHead_1_1PositionInfo.html)
- [alphaTab playback range](https://alphatab.net/docs/reference/api/playbackrange/), [tick position](https://alphatab.net/docs/reference/api/tickposition/) and [audio sync](https://alphatab.net/docs/guides/audio-video-sync/)
- [Historical discussion of JUCE AUv2 views](https://forum.juce.com/t/juce8-webview-not-working-under-auv2/61415)
- Apple’s guides to [Varispeed](https://support.apple.com/guide/logicpro/lgcp1cc678a7/mac), [Flex & Follow](https://support.apple.com/en-is/guide/logicpro/lgcpb7abb9cc/mac) and [Stem Splitter](https://support.apple.com/guide/logicpro/lgcp61bae908/mac)
- MDN on [capture settings](https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/getSettings), [output latency](https://developer.mozilla.org/en-US/docs/Web/API/AudioContext/outputLatency) and [AudioWorklet frame position](https://developer.mozilla.org/en-US/docs/Web/API/AudioWorkletGlobalScope/currentFrame)
