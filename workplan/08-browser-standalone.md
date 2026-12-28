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

**Order:** US-34 to US-36 and US-39 to US-41 need only epic 3 and can be built early if you want the browser version first. US-37 and US-38 need epics 5 and 6.

**Expect more latency than in Logic.** A browser adds roughly 10 to 30 ms round trip depending on browser and interface. It is playable, and the judging corrects for it, but Logic remains the tighter setup.

**Not included:** the original recording as backing in the browser (it needs a separate sync map), a noise gate, and effects such as delay or reverb.

---

## US-34 — I can open the trainer in a browser and load my tab · 2 pts

*As a guitarist, I want the trainer to run from a local web page, so that I can practise without opening Logic.*

**Acceptance**
- `make web` serves the app on `localhost`. It runs with no plugin present.
- A tab file is loaded by file picker or drag and drop and is still there after a reload.
- Settings and the practice log persist in the browser.

| ID | Work packet | Pts |
|---|---|---|
| US-34.1 | Browser bridge (third implementation beside plugin and mock) and the `make web` target. Tab file loading, stored in IndexedDB. | 1 |
| US-34.2 | Settings and practice log in browser storage behind the same bridge calls the plugin uses. vitest for the log store. | 1 |

---

## US-35 — I can play, stop, loop and set the tempo in the page · 3 pts

*As a guitarist, I want transport controls in the browser, so that I can slow the solo down and loop a phrase without a DAW.*

**Acceptance**
- Play, stop, and click-on-the-tab to move the playhead. The backing is the tab's other tracks through alphaTab's synth.
- A tempo control from 25 % to 120 % of the original, in 5 % steps, with pitch unchanged.
- A loop over selected bars, a count-in, and a metronome that can be switched off.
- The lead guitar track can be muted in the backing.
- The cursor, cycle highlight, tempo percentage and pass detection behave exactly as in the plugin, because the player's position is published as the same transport messages.

| ID | Work packet | Pts |
|---|---|---|
| US-35.1 | Enable alphaTab's player with its SoundFont. Play, stop and seek. Publish its position, tempo and loop range as transport messages on the browser bridge. | 2 |
| US-35.2 | Tempo control, loop by bar selection, count-in, metronome toggle, lead-track mute. | 1 |

---

## US-36 — I hear my guitar through the browser · 2 pts

*As a guitarist, I want to plug into my audio interface and hear myself with low delay, so that I can play along.*

**Acceptance**
- An input device and channel picker. Echo cancellation, noise suppression and automatic gain are off.
- The audio context asks for the lowest latency. The page shows an input level meter and the latency the browser reports.
- Monitoring can be switched on and off.

| ID | Work packet | Pts |
|---|---|---|
| US-36.1 | Guitar input with device picker, raw capture constraints, low-latency audio context, level meter, monitor switch. | 1 |
| US-36.2 | `docs/browser-setup.md`: recommended browser (Chrome), interface sample rate and buffer, use headphones. Manual check that the latency is playable; write down the measured figure. | 1 |

---

## US-37 — The detector core runs as WebAssembly · 3 pts

*As the developer, I want the browser to use the same detector as the plugin, so that there is one implementation to tune and trust.*

**Acceptance**
- `make wasm` builds `plugin/core` with Emscripten behind a small C interface.
- Fed the same audio, the WebAssembly build produces the same note events as the native build.

| ID | Work packet | Pts |
|---|---|---|
| US-37.1 | Emscripten build of `plugin/core` with a C interface (create, process block, read events). `make wasm`. Emscripten is installed as part of this packet. | 2 |
| US-37.2 | vitest: load the module in Node, feed the fixture audio from US-27, compare with `fixtures/lick.events.json`. | 1 |

---

## US-38 — My playing is judged in the browser · 3 pts

*As a guitarist, I want right and wrong notes shown on the tab in the browser too, so that the standalone version is a full trainer.*

**Acceptance**
- The detector listens to the dry input, before the amp.
- Note events carry the player's musical position and arrive on the same bridge messages as in the plugin; overlay, summary, log and ladder work unchanged.
- Timing is corrected for browser latency.

| ID | Work packet | Pts |
|---|---|---|
| US-38.1 | AudioWorklet that runs the WebAssembly detector on the dry input, stamps onsets with the player position, and posts note events to the browser bridge. | 2 |
| US-38.2 | Latency offset in the browser: default from the audio context's reported input and output latency, and the US-19 calibration run against the browser metronome. | 1 |

---

## US-39 — A simple guitar amp · 3 pts

*As a guitarist, I want an amp with gain and tone controls, so that I get a usable lead sound in the browser.*

**Acceptance**
- Signal path: input gain, high-pass to keep the low end tight, drive stage with 4× oversampling, three-band tone stack, master volume.
- Controls: gain, bass, mid, treble, master, bypass. From clean to high-gain lead.
- No crackles when turning a control while playing. Settings persist.

| ID | Work packet | Pts |
|---|---|---|
| US-39.1 | Amp as a Web Audio graph (gain, biquad filters, oversampled waveshaper). The drive curve is a pure function; vitest checks it is bounded, monotonic and odd-symmetric. | 2 |
| US-39.2 | Amp panel with the six controls, smoothed parameter changes, persisted. | 1 |

---

## US-40 — A speaker cabinet · 2 pts

*As a guitarist, I want a cabinet after the amp, so that the distortion sounds like a guitar speaker and not a fuzz box.*

**Acceptance**
- A 4×12 cabinet as a convolution with an impulse response, after the amp. Bypass switch.
- The impulse responses are in `content/ir/`, with a note on where they came from.

| ID | Work packet | Pts |
|---|---|---|
| US-40.1 | Collect a freely available 4×12 impulse response set that has several microphone captures of the same cabinet. Add `content/ir/README.md` with the source. | 1 |
| US-40.2 | Cabinet stage with a convolver node, loading an impulse response from `content/ir/`. Bypass. | 1 |

---

## US-41 — A choice of microphones on the cabinet · 2 pts

*As a guitarist, I want to choose and blend microphones, so that I can shape the tone the way a mic'd cabinet is shaped.*

Each microphone and position is one impulse response of the same cabinet.

**Acceptance**
- A microphone selector with at least three options, for example dynamic on-axis, dynamic off-axis, ribbon.
- Two microphones can be blended with a mix control.
- Switching does not click.

| ID | Work packet | Pts |
|---|---|---|
| US-41.1 | Microphone selector that swaps impulse responses with a short crossfade. Persisted. | 1 |
| US-41.2 | Second microphone slot and a blend control between the two. | 1 |
