# Epic 5 — Hearing what you play

14 points. Ends with the plugin turning your dry guitar signal into note events (pitch, start, length) stamped with Logic's musical position, validated on your own guitar.

The plugin is first in the channel strip, so it hears the clean signal before distortion. That makes pitch detection far more reliable.

At 195 BPM sixteenth notes are about 77 ms apart. Use that as a stress case. Measure how long a decision takes separately from the attack time it reports.

---

## US-16 — The plugin knows which pitch I am playing · 3 pts

*As a guitarist, I want the plugin to recognise single notes over the whole fretboard, so that it can later compare them with the tab.*

**Acceptance**
- Detects pitch from open low E (82 Hz) to the 24th fret of the high E string (about 1319 Hz), within ±10 cents on clean tones.
- Reports no pitch for silence and noise. A confident attack with no stable pitch can still carry timing information for US-22. Sustained noise must not generate a stream of attacks.
- The class has no JUCE dependency.

| ID | Work packet | Pts |
|---|---|---|
| US-16.1 | Monophonic pitch detector in `plugin/core` (YIN or McLeod): audio frames in, frequency and confidence out. Window sized for the low E; hop of about 5 ms. | 2 |
| US-16.2 | Catch2 at 44.1 and 48 kHz. Cover clean and harmonic-rich tones, a weak fundamental, both range limits, silence and seeded noise. Check cents, confidence and octave errors. | 1 |

---

## US-17 — Every note I play becomes a note event · 3 pts

*As a guitarist, I want picked and legato notes both recognised as separate notes, so that fast runs are captured.*

**Acceptance**
- A fresh pick starts a note, even at the same pitch. A discrete legato change also starts a note. Continuous bends and slides stay with the original attack (US-20).
- Ignore low-confidence pitch frames and suppress brief glitches. Document the minimum duration and confidence used. Distinguish an unpitched attack from silence.
- Give each attack an ID, onset sample and optional pitch in semitones plus cents. Pitch updates and the final duration share that ID. A held pitch produces one attack, even across blocks.

| ID | Work packet | Pts |
|---|---|---|
| US-17.1 | Note segmenter in `plugin/core`: pitch and level track in, note-on and note-off events out. Pitch-change onsets for legato, level-rise onsets for repeated notes. | 2 |
| US-17.2 | Catch2 on picked, legato, repeated and held notes plus a 75 ms run. Feed the same samples in different block sizes. Check attack count and order, onset error and maximum reporting delay. | 1 |

---

## US-18 — My notes reach the UI with Logic's position · 2 pts

*As a guitarist, I want to see the notes the plugin hears, so that I can trust it before it starts judging me.*

**Acceptance**
- Timestamp the original attack, even if confirmation takes several blocks. Apply US-19 before assigning the corrected sample to a position and loop iteration using the host transport history. Carry that identity through delayed delivery.
- A strip in the UI shows the current note name, cents off, and the last few notes.
- A reference pitch setting, default A4 = 440 Hz.
- No allocation, locks or UI calls on the audio thread. On queue overflow, mark the interrupted pass unscored and resume at the next clean boundary.

| ID | Work packet | Pts |
|---|---|---|
| US-18.1 | Pass stamped events through a bounded lock-free queue. Test sample-to-beat conversion at a block edge, a tempo change and a wrap, including delayed delivery and overflow. | 1 |
| US-18.2 | "Heard" strip in the UI. Reference pitch setting, persisted. The mock bridge can replay a recorded list of note events. | 1 |

---

## US-19 — Timing is judged fairly despite audio latency · 2 pts

*As a guitarist, I want the plugin to cancel out my interface's latency, so that notes I play on the beat are shown on the beat.*

The timing offset estimates the combined delay for this setup. A manual click test can include the player’s own tendency to rush or drag. Keep the proposed value editable.

**Acceptance**
- Subtract the accepted signed offset once in elapsed time, then map the corrected onset back to the timeline. A +25 ms offset moves a 25 ms late attack onto the beat. Keep durations unchanged.
- Collect eight separate muted attacks against eight clicks. Show the median and spread. Flag missing or double attacks and offer a retry. Keep the previous offset until the player accepts the proposal.

| ID | Work packet | Pts |
|---|---|---|
| US-19.1 | Persist the offset per host and audio setup. Prompt for recalibration after device, buffer or sample-rate changes where known. Test positive and negative offsets across tempo changes and loop boundaries. | 1 |
| US-19.2 | Implement the click test with accept, adjust and retry. Test a known offset, one outlier, missing clicks and cancellation. | 1 |

---

## US-20 — Bends and vibrato are heard as what they are · 2 pts

*As a guitarist, I want a bent note treated as one note that rises, so that bends are not counted as wrong notes.*

**Acceptance**
- Vibrato within ±50 cents never starts a new note.
- A continuous glide produces ordered pitch updates on the original attack. Preserve starting pitch, settled points and release. A new pick or a discrete legato change starts a separate event.

| ID | Work packet | Pts |
|---|---|---|
| US-20.1 | Track glide direction and stable pitches in cents under the original attack ID. Keep the segmenter independent of the score. | 1 |
| US-20.2 | Catch2 on one- and two-semitone glides, a release, vibrato at the tolerance boundary and a fresh attack after a glide. Check IDs and ordered pitch updates. | 1 |

---

## US-21 — It works on my real guitar · 2 pts

*As a guitarist, I want the detector tuned on my own playing, so that its mistakes are not counted as mine.*

**Acceptance**
- Keep dry slow, medium and full-speed takes under ignored `fixtures/takes/`. At each speed reserve an independently played repetition for validation. Label actual attacks by ear before running the detector.
- `tools/detect-wav <file>` prints the note events for a WAV file, using the same core as the plugin.
- Report the number of labelled attacks, spurious detections, misses, wrong pitches and timing errors by speed. Separate detector mistakes from deviations the guitarist actually played. Give precision, recall and median absolute onset error. These numbers diagnose reliability and never grant automatic credit in US-31.

| ID | Work packet | Pts |
|---|---|---|
| US-21.1 | Build `tools/detect-wav` and link it to `plugin/core`. Record dry takes, identify validation repetitions and keep the annotated reference local. | 1 |
| US-21.2 | Tune on the remaining repetitions, freeze settings and replay the reserved material once for evaluation. Document settings and aggregate results in `docs/logic-setup.md`. Report missing takes as skipped. | 1 |

**Known limits** — Overlapping notes can collapse to one pitch. Harmonics and dead notes receive timing-only checks (US-22). The trainer cannot confirm every component of a chord or infer which string was used.
