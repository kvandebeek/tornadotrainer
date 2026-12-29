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
