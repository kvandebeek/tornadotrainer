# Verification log

## 29 December 2026 · Shared detector and hosts

At the start of this pass, three synthetic cases had 24 expected failures. All three are now ordinary required tests. The original ±20 ms attack window, half-semitone pitch window and 46 ms reporting limit are unchanged. The additional mixed run checks event order, note pairing and reporting delay with randomly sized blocks at 44.1, 48 and 96 kHz.

- `make test` passed the native core and history suites, type checking, 42 UI tests and 10 tool tests. These include the local pitch stress cases and MusicXML regression.
- `make install`, `make validate`, `make verify-audio` and `make verify-editor` passed. The installed component passed mono/stereo sample comparison and the independent editor harness exercised both instances, five reopenings, loop boundaries, score feedback and state recall.
- The Chrome smoke run passed both complete synthetic exercise passes at 100% and 60%, plus input errors, calibration, persistence, cabinet and backing tests.

### Detector timing

`make stress` runs the core with 180 seconds of deterministic input at each of four rates, including non-finite samples, brief gaps, different pitches, 1–2048 frame blocks and resets between rates. A separate two-thread test verifies 1,000,000 ordered queue transfers through a 16-item capacity with deferred reads. The table shows one release run on this Mac. The ratio is time in the detector divided by audio duration. The timing sample covers only 128-frame callbacks, including callbacks without a new detector frame. Input generation is excluded.

| Rate | All blocks | Elapsed / audio | 128-frame samples | p99 | Maximum | Time per block |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 44.1 kHz | 16,966 | 0.64% | 1,816 | 72 µs | 749 µs | 2,902 µs |
| 48 kHz | 18,499 | 0.74% | 1,998 | 44 µs | 91 µs | 2,667 µs |
| 96 kHz | 37,223 | 0.76% | 4,094 | 41 µs | 234 µs | 1,333 µs |
| 192 kHz | 73,586 | 0.78% | 8,077 | 40 µs | 85 µs | 667 µs |

`make sanitize` repeated the stress run with AddressSanitizer and UndefinedBehaviorSanitizer. Both checks passed. The instrumented run exceeded one callback budget at 192 kHz. Profiling a whole host, sustained live playback, physical latency and accuracy on independent dry guitar takes remain separate checks.

## 29 December 2026 · Private score import

Two locally supplied PDFs were rendered for visual inspection. Both lead parts were converted locally, with fret positions checked against the printed staff geometry, durations reviewed separately and differences indexed in the private review notes. The solo edition was used for the working copy. The tracks have different reference tempos. A finger sequence was added to the practice copy as suggestions. No source material, private note data, MIDI or excerpt screenshots are in the Git commits.

A Guitar Pro export of the working copy matched the compared fields on reimport. The checker found ten missing finger indicators on chains of multiple ties. After correcting propagation, it showed zero unknown positions in that copy. The browser opened both readings, selected every measure forwards and backwards across two zoom levels, then restored the revision after reload. The working Guitar Pro file passed 100 bar selections with a 9 ms p95 including automation in one run. Tests also cover a re-pick versus a tied continuation and a new articulation under a tie.

Full-speed listening, independent video confirmation and an approved reference snapshot remain open. The detailed table of disputed bars stays in the ignored local review notes.

### Additional regression and routing checks

A later Chrome run found a decaying bend that split into two attacks on 56 of the 240 possible hop offsets. The core now checks whether a pitch change is concentrated within the transition. A regression test runs the complete bend and release at every offset. All 240 passed and both Chrome speeds returned to 30/30. The final stress and sanitizer runs passed again. At 48 kHz the second release run measured 0.83% elapsed/audio, 87 µs p99 and 406 µs maximum for 128-frame callbacks.

The Chrome tests put different tones on two synthetic channels, check the selected channel at the detector, simulate a route change, verify muted reconnection, and reload or forget local captures. An offline Chrome audio context checks the actual monitor graph. The A, B and midpoint impulse outputs matched the decoded samples with zero measured error. During 150 changes one render quantum apart, including ten replacements, the maximum adjacent change on the constant test input was 0.000571 and the peak was 0.1251 or less. Slow reads, failed replacements, mute, low gain and high gain are covered. These measurements do not establish the subjective quality of a cabinet or headphones.

`make devices` confirmed separate Core Audio input and output routes. Live monitoring was left off. See the [browser setup](browser-setup.md) for the observed configuration and [local validation procedure](logic-setup.md) for the missing recordings.

### Installed editor and file handling

The [Logic follow-up](logic-setup.md#follow-up-on-29-december-2026) exercised cycle playback, stop, a manual jump and two project tempos. The embedded editor then passed 100 jumps on a private long score in a separate Audio Unit host. Its viewport scrolled up to 12,047 pixels and returned to the beginning. All jumps showed the expected finger and a visible cursor. The original short study passed eight jumps.

Native tests exercise the local file registry with temporary files. They cover unapproved paths, empty input, cancelled selection, restore, moving a file, changing its contents and retaining links when a parse fails. The simulated host in Chrome verifies cancellation, rejection and the review required before scoring an in-place edit. Only the matching revision accepted by the editor gets a new automatic link.

### Long sessions and display timing

On the private working score, a reference stream of abstract detector events scored 404/404 at 60%, 100% and 120%. The passes used signed calibration offsets of +35, 0 and −18 ms and irregular frame delivery with a 40 ms reporting delay. A fourth pass at full speed with a +25 ms offset produced exactly the injected errors, with one wrong, one missed, one extra and 402 hits. Per-bar totals matched each pass. This uses the parsed targets as the input oracle, so it checks scoring and timing, independently of guitar recognition or the musical accuracy of the score.

In muted Chrome the full-speed run displayed all 404 hit markers. A first run measured 30.1 ms p95 on 440 overlay rebuilds. Reading height once and keeping unchanged markers brought the p95 down to 1.2 ms across 404 redraws, with a 2.0 ms maximum in that run. Timing covers event handling and forced layout on a changed marker, excluding audio rendering, GPU presentation and browser automation overhead. Run `make verify-score SCORE="path/to/your.gp"` to repeat on a score with a reference tempo.

A one-hour clock simulation at 123 BPM wrapped a four-beat loop 1,845 times, with the final position within 0.0000001 quarter notes of expectation. A skipped multi-tempo cycle now causes a seek and invalidates the partial pass. A long gap between isolated pitch readings no longer completes a bend. Tests cover two overlapping score imports and returning to the original exercise before a pending read completes.

### Three-track practice project

The local combined Guitar Pro file retains the lead of the solo edition. Both rhythm guitars from the corresponding section of the other PDF use the same common tempo as the lead. The round trip preserved all 480 written positions on each rhythm track, including 69 ties each. An independent MIDI reader matched all 1,226 attack ticks against the exported parts. The PDF comparison, individual notes and actual session stay local.

The muted Chrome test examined the real backing worker's stereo samples. It measured 63.158 s with and without the lead at full speed and 105.263 s at 60% with the lead muted. The peak changed from 0.0441 to 0.0649 when the lead was included at full speed. Length, offsets and loop edges at the first, middle and last bar were accurate to one sample. The shared two-track fixture repeats a meter and tempo change. Its equivalent durations were 9.300 s and 15.500 s.

The installed editor test restored the approved local revision via the AU ClassInfo property while open and after reopening. Logic itself listed the preset, loaded the project score and played the imported regions with output muted. The [Logic guide](logic-setup.md#follow-up-on-29-december-2026) records where the cursor was checked.

### Speed Only and practice credit

The initial real Logic check exposed a discrepancy of 190 BPM reported against about 133 BPM elapsed. The corrected build displayed 133 BPM and 70% in Logic during the same Speed Only check. The installed AU test also paces callbacks at 70% across a nominal 160 BPM and checks the stopped state. The independent dual-tempo test covers 10 seconds at normal rate, 14.286 seconds at 70%, and separate cases for time jitter, offline renders, missing frames, seeks, wraps and uncertain credit.

The provisional local snapshot passed its SHA-256 manifest and re-opened in muted Chrome. After 100 bar jumps the p95 was 15 ms including automation. All 404 reference markers appeared, with 1.20 ms p95 and 2.10 ms maximum measured redraw. The local notes and per-position list explicitly separate proposed fingers from verification. Audio and video review are still outstanding.

### Optional pedal integration

`make verify-pedals` checked the registered Chainsaw Drive, Metal Contour and Black Choir effects under AudioToolbox. Each effect ran with and without the installed trainer in front of it. The 18 comparisons combined three effects, mono and stereo, and 44.1, 48 and 96 kHz. Callbacks cycled through seven sizes from 1 to 1,024 frames. All 3,400,164 output samples were bit-identical across the two paths. The harness also rejects a silent, non-finite or unchanged pedal output. This signal test leaves the record-enabled Logic listening check open.

### Separate Chrome playback

The browser route tests use a synthetic input and simulated selectable devices. They verified switching the playback sink while monitored, reconnecting muted, keeping the route for click-only playback, rejecting a missing output and cancelling an older pending device request. Unplug simulation stopped both playback and capture. The real Chrome sink API separately rejected an unavailable device on an unconnected graph. The first asynchronous playback change interfered with immediate calibration. Restoring synchronous play on the already connected capture clock fixed that regression. Eight-click calibration, signed timing offsets, both synthetic passes and the private score replay then passed again.

### Real-time playback and final regression pass

The final suite covered 46 core cases, two history cases, 55 UI tests and 16 tool tests. These include multi-tie finger propagation, pinch harmonics, muted notes, pre-bends and releases. The tracker test checks each packet against its workplan and requires a follow-up for every open packet. Chrome rendered the tracker at 390 and 1,280 pixels without page overflow.

A separate muted Chrome check ran the real transport without supplying detector events. It followed the cursor once per animation frame and compared the playback sequence with the expanded score. The four-bar exercise took 6.010 s against 6.000 s expected. The repeat across the meter and tempo change took 9.310 s against 9.300 s. Two complete runs of the private score took 63.192 and 63.174 s against 63.158 s. Neither run showed a hidden or off-screen cursor in any sampled frame. The second pass covered all 50 bars and 3,790 frames, with a 16.8 ms p95 frame interval and 11,954 pixels of scrolling. These results include display scheduling and startup. They do not measure analog output latency.

Across the last two score replays, the 100 automated jumps measured 10 ms and 8 ms p95. Updating all 404 feedback markers took 1.10 ms p95 and 2.10 ms maximum per redraw. The backing tests again matched the selected boundaries to one sample. The local snapshot passed all 26 checksum entries and the active Logic project data matched its saved snapshot. See [extended checks](build.md#repeat-the-extended-checks) to repeat the automated portions.

The last release benchmark used 0.61–0.73% of audio duration for detector processing across 44.1–192 kHz. At 48 kHz, the 128-frame callbacks took 40.8 µs p99 and 50.7 µs maximum with 2,667 µs available. All 1,000,000 queue items arrived in order in both the optimized and instrumented runs. Neither sanitizer reported an error.

### Calibration across page reloads

A second Chrome run used the browser’s built-in virtual audio devices and its own capture and output APIs. In the previous build a +27 ms correction became zero after a reload. Chrome replaced the group IDs even though the device IDs stayed the same. The trainer now uses the group only to identify a default route within a device list when there is a unique match. New keys keep hardware names out of the saved settings and history.

The regression test retained +27 ms on the initial route, started a different input at zero, restored the original offset, saved −12 ms for a second playback device, reloaded again and recalled both corrections independently. It passed three consecutive runs. Unit tests cover rotated groups, a change of default output, identical device names, sample rate and input channel. These virtual devices exercise Chrome’s routing and storage behavior. The Scarlett and Mac headphone connection still needs a playing check.

### Installed Audio Unit endurance

`make verify-soak` exercised a registered component through AudioToolbox without an editor, audio device or reader draining the event queues. Each run rendered 30 minutes of mono and 30 minutes of stereo at 48 kHz with 512-frame buffers. The signal combined repeated synthetic bursts, short gaps and a distinct second channel. Over three runs, every one of the 777,600,000 samples matched bit for bit across 1,012,500 renders. The component reported zero added latency.

| Offline run | Mono p99 / max | Stereo p99 / max | Renders over 10.67 ms |
| --- | ---: | ---: | ---: |
| Alongside browser tests | 0.188 / 20.781 ms | 0.189 / 4.217 ms | 1 |
| First repeat | 0.118 / 3.145 ms | 0.117 / 2.274 ms | 0 |
| Second repeat | 0.115 / 1.448 ms | 0.117 / 1.740 ms | 0 |

Elapsed time includes the host wrapper and scheduling. Test signal generation and the final memory comparison are outside the timer. The first outlier was not instrumented for thread CPU, so its cause is unknown. The repeat runs also sampled thread CPU, which peaked at 0.312 ms per render. The test process footprint at the end of each half hour was within 0.02 MiB of the reading one minute into that half. This is a spot check of memory usage. Offline execution does not predict every live Logic deadline or measure the hardware round trip.
