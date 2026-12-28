# Epic 2 — Foundation: a plugin in Logic that sees the transport

10 points. Ends with a plugin on your guitar track that shows Logic's position, tempo and loop in a web UI.

---

## US-05 — The repo builds and tests run · 2 pts

*As the developer, I want one command to build and one to test, so that every later packet can be verified the same way.*

**Acceptance**
- `make build` produces the plugin and the UI bundle. `make test` runs C++ and TypeScript tests, and the `tools/tab-diff` test from US-02, and all pass.
- JUCE is fetched at a pinned version, not vendored.

| ID | Work packet | Pts |
|---|---|---|
| US-05.1 | Repo layout, `.gitignore` (build output, `node_modules`, audio in `content/`), root `Makefile` with `build`, `test`, `install`, `validate`. CMake project that fetches JUCE 8 at a pinned tag and Catch2 v3. | 1 |
| US-05.2 | `ui/` as a Vite + TypeScript project with vitest. One trivial passing test on each side, both run by `make test`. | 1 |

---

## US-06 — The plugin sits on my guitar track and leaves my tone alone · 2 pts

*As a guitarist, I want to insert the plugin before my amp sim, so that it can hear my dry guitar without changing what I hear.*

**Acceptance**
- "Tornado Trainer" appears in Logic under Audio Units effects, on mono and stereo tracks.
- Audio out equals audio in. Reported latency is zero.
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
- A web page bundled with the plugin is visible in the plugin window in Logic.
- A message goes from C++ to the page and from the page to C++.
- Closing and reopening the plugin window five times, and reopening the Logic project, does not crash or blank the view.
- The decision is written into the README. If the web view fails, the fallback (UI served on `localhost`) is built here instead, within the same score.

| ID | Work packet | Pts |
|---|---|---|
| US-07.1 | Plugin editor with `WebBrowserComponent` and a resource provider that serves the built UI bundle. A "hello" page shows in Logic. | 2 |
| US-07.2 | Message round trip in both directions through a single `bridge` module on the UI side. Run the open/close and project-reload checks. Record the decision in the README. | 1 |

---

## US-08 — I see Logic's transport in the plugin · 3 pts

*As a guitarist, I want the plugin to show where Logic's playhead is, so that I know the two are in sync before the tab is added.*

**Acceptance**
- The plugin shows bar and beat, tempo, playing or stopped, and the cycle range, and they match Logic's LCD while playing, looping and after jumping the playhead.
- The UI also runs in a normal browser with a simulated transport, for development.

| ID | Work packet | Pts |
|---|---|---|
| US-08.1 | Read the host playhead in `processBlock`: position in quarter notes, tempo, play state, cycle start and end. Publish it to the message thread without locking. | 1 |
| US-08.2 | A timer sends the transport to the UI about 30 times a second. The UI shows bar.beat, BPM, play state and cycle range. | 1 |
| US-08.3 | Mock bridge for development: the UI opened in a browser gets a simulated transport (play, stop, loop, tempo) from on-page controls. | 1 |

**Tests:** none automated beyond US-05. The transport is checked by eye against Logic.
