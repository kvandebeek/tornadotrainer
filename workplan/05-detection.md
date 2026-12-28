# Epic 5 — Hearing what you play

14 points. Ends with the plugin turning your dry guitar signal into note events (pitch, start, length) stamped with Logic's musical position, validated on your own guitar.

The plugin is first in the channel strip, so it hears the clean signal before distortion. That makes pitch detection far more reliable.

Speed sets the difficulty: sixteenth notes near 195 BPM are about 77 ms apart, so the detector must decide within a few tens of milliseconds.

---

## US-16 — The plugin knows which pitch I am playing · 3 pts

*As a guitarist, I want the plugin to recognise single notes over the whole fretboard, so that it can later compare them with the tab.*

**Acceptance**
- Detects pitch from open low E (82 Hz) to the 24th fret of the high E string (about 1319 Hz), within ±10 cents on clean tones.
- Reports "no pitch" for silence and noise.
- The class has no JUCE dependency.

| ID | Work packet | Pts |
|---|---|---|
| US-16.1 | Monophonic pitch detector in `plugin/core` (YIN or McLeod): audio frames in, frequency and confidence out. Window sized for the low E; hop of about 5 ms. | 2 |
| US-16.2 | Catch2: sine and harmonic-rich tones across the range within ±10 cents; a tone with a weak fundamental does not jump an octave; silence and white noise give no pitch. | 1 |

---

## US-17 — Every note I play becomes a note event · 3 pts

*As a guitarist, I want picked and legato notes both recognised as separate notes, so that fast runs are captured.*

**Acceptance**
- A new note starts when the pitch settles on a different semitone, or when the same pitch is re-attacked.
- Notes shorter than a minimum length and low-confidence frames are ignored.
- Each event carries the nearest semitone, the deviation in cents, start and length in samples.

| ID | Work packet | Pts |
|---|---|---|
| US-17.1 | Note segmenter in `plugin/core`: pitch and level track in, note-on and note-off events out. Pitch-change onsets for legato, level-rise onsets for repeated notes. | 2 |
| US-17.2 | Catch2 on synthesized sequences: separately picked notes, pitch changes with no re-attack, the same pitch three times, and a run with notes 75 ms apart. | 1 |

---

## US-18 — My notes reach the UI with Logic's position · 2 pts

*As a guitarist, I want to see the notes the plugin hears, so that I can trust it before it starts judging me.*

**Acceptance**
- Each note event carries its start in quarter notes on Logic's timeline, accurate to the sample within the block.
- A strip in the UI shows the current note name, cents off, and the last few notes.
- A reference pitch setting, default A4 = 440 Hz.
- No allocation or locking on the audio thread.

| ID | Work packet | Pts |
|---|---|---|
| US-18.1 | Stamp onsets with the host position (block position plus sample offset at the effective tempo). Lock-free queue from audio thread to message thread. Send `note` events over the bridge. Catch2 for the stamping arithmetic. | 1 |
| US-18.2 | "Heard" strip in the UI. Reference pitch setting, persisted. The mock bridge can replay a recorded list of note events. | 1 |

---

## US-19 — Timing is judged fairly despite audio latency · 2 pts

*As a guitarist, I want the plugin to cancel out my interface's latency, so that notes I play on the beat are shown on the beat.*

You play in time with what you hear, and what you hear is late by the output latency; your signal then arrives late again by the input latency. Without a correction, every note looks late.

**Acceptance**
- A latency offset in milliseconds, applied to every onset, persisted.
- A calibration that proposes the value.

| ID | Work packet | Pts |
|---|---|---|
| US-19.1 | Latency offset setting applied to onset stamps. | 1 |
| US-19.2 | Calibration: play one muted note per click for eight beats; the plugin proposes the median offset and you accept or adjust it. vitest for the median calculation, including one outlier. | 1 |

---

## US-20 — Bends and vibrato are heard as what they are · 2 pts

*As a guitarist, I want a bent note treated as one note that rises, so that bends are not counted as wrong notes.*

**Acceptance**
- Vibrato within ±50 cents never starts a new note.
- A continuous pitch movement without a new attack produces events flagged as a glide, each with its settled pitch and cents deviation. The matcher uses the tab to decide whether a glide is a bend or a slide (US-26).

| ID | Work packet | Pts |
|---|---|---|
| US-20.1 | Glide handling in the segmenter: glide flag, settled pitch, cents deviation, vibrato tolerance. | 1 |
| US-20.2 | Catch2: a glide up one semitone and up two semitones give a glide event at the target; ±30 cents vibrato gives a single note. | 1 |

---

## US-21 — It works on my real guitar · 2 pts

*As a guitarist, I want the detector tuned on my own playing, so that its mistakes are not counted as mine.*

**Acceptance**
- Three dry takes of your playing are in `fixtures/takes/` (slow, medium, full speed).
- `tools/detect-wav <file>` prints the note events for a WAV file, using the same core as the plugin.
- The measured rate of detector errors at each speed is written in `docs/logic-setup.md`. This number sets the "clean pass" tolerance in US-31.

| ID | Work packet | Pts |
|---|---|---|
| US-21.1 | `tools/detect-wav`: a small command-line program linking `plugin/core`. Record the three takes in Logic and export them dry. | 1 |
| US-21.2 | Adjust detector and segmenter settings against the takes. Count remaining errors by hand against what was actually played and record the rate. | 1 |

**Known limits, accepted:** two notes ringing together (double stops, sweep notes bleeding into each other) are heard as one pitch. Pinch and natural harmonics may be heard at an unexpected octave; the tab marks them and they are judged on timing only (US-22).
