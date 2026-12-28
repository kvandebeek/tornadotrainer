# Epic 2 — Foundation: a plugin in Logic that sees the transport

10 points. Ends with a plugin on your guitar track that shows Logic's position, tempo and loop in a web UI.

---

## US-05 — The repo builds and tests run · 2 pts

*As the developer, I want one command to build and one to test, so that every later packet can be verified the same way.*

**Acceptance**
- From a fresh checkout, the documented prerequisites and `make build` produce the native test target and bundled UI, plus the AU once US-06 lands without private content. `make test` runs C++ and TypeScript tests plus `tools/tab-diff` once US-02 lands.
- Pin JUCE and Catch2 in CMake. Commit the JS lockfile and use the same alphaTab version for tools and UI. Record the toolchain versions used for the build.

| ID | Work packet | Pts |
|---|---|---|
| US-05.1 | Check prerequisites, extend `.gitignore` for generated files and set up root `Makefile` targets `build`, `test`, `install`, `validate`. Fetch pinned JUCE 8 and Catch2 v3 with CMake. | 1 |
| US-05.2 | `ui/` as a Vite + TypeScript project with vitest. One trivial passing test on each side, both run by `make test`. | 1 |

---

## US-06 — The plugin sits on my guitar track and leaves my tone alone · 2 pts

*As a guitarist, I want to insert the plugin before my amp sim, so that it can hear my dry guitar without changing what I hear.*

**Acceptance**
- "Tornado Trainer" appears in Logic under Audio Units effects, on mono and stereo tracks.
- Audio out equals audio in on every channel, even with the editor closed. Report zero added latency. Test a mono impulse and distinct stereo inputs across multiple block sizes. Repeat once detection is enabled.
- `auval` passes.

| ID | Work packet | Pts |
|---|---|---|
| US-06.1 | JUCE Audio Unit effect target (`aufx`), mono and stereo pass-through, zero latency. `make install` copies it to `~/Library/Audio/Plug-Ins/Components`. | 1 |
| US-06.2 | `make validate` runs `auval` on the plugin. Manual check in Logic: insert before the amp sim, record-enable the track, confirm the tone is identical with the plugin on and bypassed. | 1 |

---

## US-07 — Spike: a web UI inside the Logic plugin window · 3 pts

*As the developer, I want to know whether a web view works inside an Audio Unit in Logic, so that the tablature can be built with alphaTab.*

This is the decision gate for the architecture. See "Main risk and fallback" in the [README](README.md).

**Acceptance**
- The installed AU loads bundled HTML, JS, a local font and a small binary resource with the development server stopped. A missing resource gives a visible error.
- Verify a message round trip and a fresh state snapshot when the editor reopens. Two instances on different tracks must never exchange state.
- Closing and reopening the plugin window five times, and reopening the Logic project, does not crash or blank the view.
- Record Logic, macOS and JUCE versions, the observed result and the decision in the workplan README. If embedding fails, exercise the same checks using a loopback-only browser UI for each instance. The fallback keeps audio in Logic.

| ID | Work packet | Pts |
|---|---|---|
| US-07.1 | Build a `WebBrowserComponent` editor with bundled resources and check it in the installed AU. | 2 |
| US-07.2 | Message round trip in both directions through a single `bridge` module on the UI side. Run the open/close and project-reload checks. Record the decision in the README. | 1 |

---

## US-08 — I see Logic's transport in the plugin · 3 pts

*As a guitarist, I want the plugin to show where Logic's playhead is, so that I know the two are in sync before the tab is added.*

**Acceptance**
- The plugin shows bar and beat, tempo, playing or stopped, and the cycle range, and they match Logic's LCD while playing, looping and after jumping the playhead.
- Missing position, tempo or active loop bounds show as unavailable. Suspend affected scoring until the clock is reliable. Never substitute zero or a guessed tempo.
- The mock browser bridge replays the same messages, including missing fields, stops, seeks and wraps.

| ID | Work packet | Pts |
|---|---|---|
| US-08.1 | In `processBlock`, snapshot available block start samples, quarter notes, BPM, meter, play state and cycle bounds. Publish without locking. Mark discontinuities before UI updates can merge them. | 1 |
| US-08.2 | Publish position about 30 times per second. Preserve seek, stop and wrap transitions even when two fall between updates. Show bar.beat, BPM, state and cycle range. | 1 |
| US-08.3 | Mock controls for play, stop, seek, loop and tempo. Replay a wrap, a manual jump and unavailable host data in tests. | 1 |

Check bar, beat and loop boundaries against Logic’s LCD. Record which [optional playhead fields](https://docs.juce.com/master/classjuce_1_1AudioPlayHead_1_1PositionInfo.html) are actually present.
