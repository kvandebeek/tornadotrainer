# Epic 8 — Standalone in the browser, with amp, cabinet and microphones

20 points. Ends with the same trainer running in a browser without Logic: you plug in, get a guitar tone from a simple built-in amp, cabinet and microphone chain, and play along with the tab at any tempo, with the same played-versus-tab judging.

It reuses the UI, the matcher and the practice features unchanged. Only the host side differs: a browser bridge replaces the plugin.

| | Logic plugin | Browser standalone |
|---|---|---|
| Clock, tempo, loop | Logic | alphaTab's player, controlled in the page |
| Backing | Logic instruments or the original recording | alphaTab's built-in synth playing the tab's other tracks |
| Guitar tone | Your Logic plugins | Built-in amp, cabinet, microphones (Web Audio) |
| Note detection | C++ core in the plugin | The same C++ core compiled to WebAssembly, in an AudioWorklet |
| Storage | Plugin state and a log file | Browser storage |

**Dependencies** — After epic 3, US-34–36 can open scores, play backing and monitor input. The amp chain (US-39–41) needs US-36. US-37 needs the native reference from US-27. US-38 brings these together with the matcher and practice rules from epics 6–7. Check log persistence and pass summaries once those shared features are available.

**Latency** — Measure this browser, interface and buffer setup. A timing correction can improve judgement, but the sound the player monitors still has the actual round-trip delay.

**Not included:** the original recording as backing in the browser (it needs a separate sync map), a noise gate, and effects such as delay or reverb.

---

## US-34 — I can open the trainer in a browser and load my tab · 2 pts

*As a guitarist, I want the trainer to run from a local web page, so that I can practise without opening Logic.*

**Acceptance**
- `make web` serves the app on `localhost`. It runs with no plugin present.
- Load a local file by picker or drop. Restore the last valid tab and settings on reload. Reuse US-09 validation and provide a way to forget the saved tab without erasing the practice log.
- Use the US-30 log format in browser storage, separately from Logic. If storage is unavailable or full, keep the current session usable and clearly mark unsaved changes. No selected files or microphone data leave the device.

| ID | Work packet | Pts |
|---|---|---|
| US-34.1 | Browser bridge (third implementation beside plugin and mock) and the `make web` target. Tab file loading, stored in IndexedDB. | 1 |
| US-34.2 | Store settings and practice summaries through the bridge. Test reload, forgetting a tab, invalid replacement data, denied storage and quota failures. | 1 |

---

## US-35 — I can play, stop, loop and set the tempo in the page · 3 pts

*As a guitarist, I want transport controls in the browser, so that I can slow the solo down and loop a phrase without a DAW.*

**Acceptance**
- Play, stop, and click-on-the-tab to move the playhead. The backing is the tab's other tracks through alphaTab's synth.
- A tempo control from 25 % to 120 % of the original, in 5 % steps, with pitch unchanged.
- A loop over selected bars, a count-in, and a metronome that can be switched off.
- Lead mute affects the backing only. Keep the lead visible and scorable. With no other tracks, allow click-only practice.
- Publish the same transport events as US-08. Verify cursor, loop highlight, tempo and pass boundaries against the same fixture in both hosts. Count-in never earns credit or creates misses. A seek abandons the current attempt.

| ID | Work packet | Pts |
|---|---|---|
| US-35.1 | Load alphaTab and its SoundFont from local resources. Enable play when ready. Keep the tab readable and explain a loading failure. Publish position, tempo and range on the bridge. | 2 |
| US-35.2 | Tempo control, loop by bar selection, count-in, metronome toggle, lead-track mute. | 1 |

---

## US-36 — I hear my guitar through the browser · 2 pts

*As a guitarist, I want to plug into my audio interface and hear myself with low delay, so that I can play along.*

**Acceptance**
- Request input only on a user action. Allow device and channel selection. Request raw audio with echo cancellation, noise suppression and automatic gain off. Inspect the [actual settings](https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/getSettings) and warn if processing remains enabled.
- Request low latency, show a dry input level meter with clipping indication and label available browser estimates separately from measured round-trip delay.
- Start monitoring muted. Switching monitoring off keeps detection available. Disconnecting or stopping input releases the old stream and stops scoring. Permission denial and device removal each offer a recovery action. Tab playback stays usable without input.

| ID | Work packet | Pts |
|---|---|---|
| US-36.1 | Build input selection, meter and monitor switch. Test refused permission, missing device, channel selection, device switch and track loss. Verify that retry leaves exactly one active stream. | 1 |
| US-36.2 | Document Chrome setup with headphones, interface, sample rate and buffer in `docs/browser-setup.md`. Test with the interface, note how delay was measured and record whether monitoring was playable. | 1 |

---

## US-37 — The detector core runs as WebAssembly · 3 pts

*As the developer, I want the browser to use the same detector as the plugin, so that there is one implementation to tune and trust.*

**Acceptance**
- `make wasm` builds `plugin/core` with Emscripten behind a small C interface.
- Feed the same samples as US-27 to both builds at both speeds. Require identical attack order, pitches, gesture flags and matcher results. Allow at most one sample of timestamp difference and one cent of pitch deviation. Report the first mismatch.

| ID | Work packet | Pts |
|---|---|---|
| US-37.1 | Emscripten build of `plugin/core` with a C interface (create, process block, read events). `make wasm`. Emscripten is installed as part of this packet. | 2 |
| US-37.2 | Run WebAssembly in Node on the US-27 inputs at both speeds. Compare with fresh native output and the reviewed reference across block sizes. | 1 |

---

## US-38 — My playing is judged in the browser · 3 pts

*As a guitarist, I want right and wrong notes shown on the tab in the browser too, so that the standalone version is a full trainer.*

**Acceptance**
- The detector listens to the dry input, before the amp.
- Map [AudioWorklet frame positions](https://developer.mozilla.org/en-US/docs/Web/API/AudioWorkletGlobalScope/currentFrame) to the player timeline. Keep sample positions through delayed message delivery. Reset the mapping on seek, wrap or resume while preserving the previous pass’s pending events.
- Compare an identical scripted performance in both hosts at 60 % and 100 %, including a tempo change and a loop. Expect the same per-note results and one summary per completed pass. Changing monitor, gain, cabinet or microphone settings leaves detection unchanged.

| ID | Work packet | Pts |
|---|---|---|
| US-38.1 | Run the compiled detector on dry input. Test the mapping with delayed callbacks, a suspended context and a wrap. Confirm the full bridge path with the original fixture in Chrome. | 2 |
| US-38.2 | Calibrate with the browser click (US-19). Keep a separate offset for this device and sample rate. Browser [output latency](https://developer.mozilla.org/en-US/docs/Web/API/AudioContext/outputLatency) estimates only part of the path. Do not add it again after calibration. | 1 |

---

## US-39 — A simple guitar amp · 3 pts

*As a guitarist, I want an amp with gain and tone controls, so that I get a usable lead sound in the browser.*

**Acceptance**
- Signal path: input gain, high-pass to keep the low end tight, drive stage with 4× oversampling, three-band tone stack, master volume.
- Controls: gain, bass, mid, treble, master, bypass. From clean to high-gain lead.
- Manual check with a dry take at clean and high gain. Adjust all controls and toggle bypass during playback. Listen for clicks, check output level and verify settings after reload.

| ID | Work packet | Pts |
|---|---|---|
| US-39.1 | Amp as a Web Audio graph (gain, biquad filters, oversampled waveshaper). The drive curve is a pure function; vitest checks it is bounded, monotonic and odd-symmetric. | 2 |
| US-39.2 | Amp panel with the six controls, smoothed parameter changes, persisted. | 1 |

---

## US-40 — A speaker cabinet · 2 pts

*As a guitarist, I want a cabinet after the amp, so that the distortion sounds like a guitar speaker and not a fuzz box.*

**Acceptance**
- A 4×12 cabinet as a convolution with an impulse response, after the amp. Bypass switch.
- Load user-supplied impulse responses from local `content/ir/` with their provenance. Use synthetic impulses for automated tests. Silence, unreadable files and failed decoding leave the previous cabinet active or the empty cabinet bypassed.

| ID | Work packet | Pts |
|---|---|---|
| US-40.1 | Validate a local set of captures of the same 4×12 cabinet and record source, microphone and position locally. Document the expected files and import procedure in `docs/browser-setup.md`. | 1 |
| US-40.2 | Load the cabinet into a convolver with bypass. Test a synthetic impulse with leading silence, a silent file and a decode error. Check for unintended gain and delay. | 1 |

---

## US-41 — A choice of microphones on the cabinet · 2 pts

*As a guitarist, I want to choose and blend microphones, so that I can shape the tone the way a mic'd cabinet is shaped.*

Each microphone and position is one impulse response of the same cabinet.

**Acceptance**
- A microphone selector with at least three options, for example dynamic on-axis, dynamic off-axis, ribbon.
- Two microphones can be blended with a mix control.
- Switch only when a new capture is ready. A slow earlier request cannot override a newer choice. Crossfade without clicks. The two blend endpoints reproduce the selected microphones individually.

| ID | Work packet | Pts |
|---|---|---|
| US-41.1 | Microphone selector that swaps impulse responses with a short crossfade. Persisted. | 1 |
| US-41.2 | Add a second slot and blend. Test both endpoints, the midpoint, rapid switching and a failed replacement. Check by ear on the same dry performance. | 1 |
