# Logic Pro setup

1. Follow the [build instructions](build.md). Run `make install` from the repository root to build, ad-hoc sign and copy **Tornado Trainer.component** to your own `~/Library/Audio/Plug-Ins/Components`. This replaces the development copy at that path. Reopen the host after updating the plug-in.
2. Run `make validate` and `make verify-audio`. If the first validation immediately after installation says it cannot find the component, give macOS time to register it and retry. The Audio Unit identifier is `aufx TnTr Kvda`.
3. In Logic, choose **Audio FX → Audio Units → KVDB Audio → Tornado Trainer** on a mono or stereo guitar channel, above the amp sim. Enable input monitoring on that track. Keep Logic in charge of tempo, playback and cycle.
4. To remove the development copy, close the host and move just `Tornado Trainer.component` out of the user Components folder.

## From an empty project

1. Choose a local score with a guitar part. Run `tools/tab2midi fixtures/lick.alphatex` to try the exercise or substitute your own score path. The file appears under `content/`. Keep the Logic project and recordings there too.
2. Use **File → Import → MIDI File…** and choose **Import Tempo**. Confirm the meter and tempo before playing. Assign Logic instruments to the supplied drums, bass and rhythm tracks. Keep the lead as a guide or mute it. For a lead-only score, practise with the click.
3. Add a mono audio track for your dry guitar. Use a small I/O buffer that plays reliably on your setup. Start with 64 or 128 samples as a trial. Place Tornado Trainer first, then your pedals and amp. Use the same score and track in the AU. Align the first full downbeat, taking any pickup into account.
4. Check the first downbeat, every repeat or meter change and the last bar against the tab cursor. Choose an inclusive range in **Practice settings**. Logic’s cycle temporarily narrows the scoring region. Start at its beginning or in the lead-in. See [scoring and calibration](practice.md).
5. For a single tempo, change project BPM directly. To scale a tempo map, choose the Custom LCD, open **View → Customize Control Bar and Display**, enable **Varispeed** and use **Speed Only**. For 70% set −30%. Begin with a lead-in. Allow a second of continuous playback for a speed reading.

### How to read tempo

The stopped display shows the project BPM when available. During playback the trainer measures elapsed time at audio callbacks, independently of screen refresh. **Timing** and a dash mean the speed is still uncertain. A stop, seek, loop wrap or device change starts a new measurement. Short loops under 0.8 seconds may never establish a speed. Use a longer range for ladder credit.

Logic can report the original project tempo to the AU under Speed Only. The trainer fits the ratio of processed audio time to real time over the last 0.8–2 seconds and multiplies each project tempo by that ratio. Score positions and detector timestamps stay in the host's sample clock. An unstable reading suppresses speed credit. The display rounds to one decimal place. The ladder retains the unrounded measurement, so a displayed percentage near a threshold can fall just short. Prefer a direct project BPM for a single-tempo exercise.

## Recalling a local score in Logic

Run `tools/logic-preset path/to/score.gp`. It validates the score and creates `content/score.aupreset` plus a local link in `~/Library/Application Support/TornadoTrainer/links`. The preset contains the revision and initial range. The path and score stay on this Mac. The tool refuses to overwrite an existing export or redirect an existing link. Open a moved file in the AU to approve the new location.

Copy the preset into `~/Library/Audio/Presets/KVDB Audio/Tornado Trainer/` under a unique name. In the top-left Logic plug-in menu, choose the new preset. Check the title, guitar track, downbeat and first and last bars. `make verify-preset PRESET="content/score.aupreset"` checks a live preset change and reopening in the separate AU test host.

## Using your own recording

Import a supplied recording on a separate track. Keep an untouched copy. Align the same first full downbeat and place markers at the solo boundaries. Check the transient positions against MIDI at the start, middle and end. Use Flex & Follow with a checked tempo map or Speed Only for the complete project. Check at 70% and 100% before relying on an isolated stem for comparison.

Measure a stable pitch in Logic’s tuner. For an offset of `c` cents, enter `440 × 2^(c/1200)` Hz in **Practice settings**. Keep the measured offset, file revision, track, first downbeat and alignment observations in local `content/TAB-NOTES.md`. These listening, tuning and session-alignment checks require the supplied material and remain open.

## Checks on this Mac

The registered effect passed Apple’s AU validator. The separate AudioToolbox harness opened it without an editor, sent an impulse and an independent second channel at 48 kHz, and checked every output sample at sizes 1, 32, 63, 128, 256, 511 and 1024. Both mono and stereo were bit-identical with zero reported latency. Neither test requires a microphone or a connected guitar.

### Logic Pro 12.0, macOS 27.2.1, JUCE 8.0.18-security

On 28 December 2026 the embedded view loaded from the installed component with both web servers stopped. Logic listed the effect under KVDB Audio. The test project used a mono audio channel and Stereo Out with one instance on each. A local 220 Hz test signal on the track registered as A3 at zero cents around −58 dBFS with the output muted. The editor displayed 120 BPM, 4/4, playing state and a cycle of 0–16 quarter notes. The tab cursor, neck and finger diagram were visible. Five window reopenings and a full project close and reload completed. After reopening, the view again displayed the exercise, moving position and cycle off.

The bar display was marked approximate. The test did not establish exact bar numbering across meter changes. On a stopped track the LCD moved back to bar 1 while the last processed position was bar 4. The follow-up build clears stale transport fields and disables alignment after audio callbacks stop. The independent installed-editor check verifies idle and resume. Repeat this specific check in Logic with a live input.

The selected interface was unavailable during the December 28 check. See the [follow-up](#follow-up-on-29-december-2026) for the later Scarlett, transport and timing checks.

## Practice screen

The default original exercise starts at the host's quarter-note position zero. Use **Set first downbeat here** at the first full bar to move it. A pickup precedes the anchor. Cycle bounds and the anchor are in quarter notes (QN). An approximate bar number has an ≈ prefix when the host omits the bar count or downbeat. A dash means information is unavailable. Before and after the score there is no active fret. When Logic suspends the channel, the display switches to **Idle**. Start playback or enable monitoring to refresh it.

**Open tab** reads a local Guitar Pro, MusicXML or alphaTex file. The project saves the approved path and revision. Reopen a moved file with **Open tab**. An identical copy retains its history. Confirm the track and range if its contents changed. Choose a six-string guitar track with string and fret information in its first voice. The cursor follows the first voice. The hand shows the supplied fretting finger for a single note. Missing guidance reads **Unknown**. Chords stay visible in the score without a single-finger recommendation. The project remembers the alignment, selected range, zoom, editor size and finger choices. Use **Original study** to return to the exercise.

For an independent editor check in a logged-in desktop session, run `make verify-editor` after installing. This opens two test windows with simulated host callbacks and compares the embedded WebKit results after reopening the first editor five times. It writes a screenshot to `build/editor.png`. No Logic project or audio interface is involved.

## Input and pitch

**Input** shows the peak across channels in the latest processed block. **Heard · L** shows the detected note and cents from A4 = 440 Hz. The detector listens to the mono input or the left channel of a stereo track. Put the dry guitar there, before distortion, harmony or the amp sim. The monophonic detector also reports attacks, estimates pitch changes and scores complete passes. It cannot identify a physical string, fret or finger.

The YIN detector uses roughly 27 ms of history and a 5 ms hop. It averages small groups of samples at higher input rates. A frame below −80 dBFS RMS or without a reliable period clears the reading. Tests cover each of 49 semitones from E2 through E6 at 44.1, 48 and 96 kHz with clean, harmonic-rich and weak-fundamental inputs, plus silence, seeded noise and reinitialization. The installed AU editor test feeds 440 and 110 Hz through independent instances.

Further synthetic tests cover pitches between the semitones at 44.1 to 192 kHz, picked, slurred and tapped runs down to 40 ms a note, tremolo picking, slow and fast bends, vibrato, soft, palm-muted, dead, out-of-tune and overdriven notes, hum, hiss, a second string ringing 30 dB down, and attacks at any buffer or analysis offset. In these a note reads within 10 cents from 35 ms after its attack. Palm mutes on the low strings read up to 14 cents sharp. A second string 20 dB down or louder can shift the reading or its octave. Two strings at equal level read as no pitch or as a pitch that neither string plays.

Attack detection uses a peak gate of 0.00055 and rejects an isolated sound ending before two 5 ms hops. Two quiet hops end the event. The detector waits 30–45 ms for a pitched attack with at least 90% confidence, then reports an unpitched attack if the signal persists without a reliable period. A repeated pick can also be identified by a short high-frequency burst. A discrete change between settled pitches can start a legato event. Updates wait four additional hops so the previous note ends before the new one begins.

The [regression and performance checks](verification.md) include hammer-ons, pull-offs and taps, short-stop tremolo and low fifths. These are synthetic inputs. Real guitar validation remains open.

## Evaluate labelled recordings locally

Record the **dry** mono input at slow, medium and full speed. At each speed set aside an independently played repetition before adjusting the detector. Leave enough silence for the last release. Export unprocessed WAV files under ignored `fixtures/takes/`. A stereo file uses its left channel. Keep the validation recordings separate from the repetitions used for tuning.

Before running the detector, listen to each recording and mark the actual attacks, including any playing errors, relative to the beginning of that WAV. Keep `labels.json` in the same folder. It holds an array with one object per recording. This example shows the format of one entry.

```json
[
  {
    "file": "slow-01.wav",
    "role": "tune",
    "speed": "slow",
    "concert": 440,
    "attacks": [{"ms": 620, "midi": 57}, {"ms": 955, "midi": null}]
  }
]
```

Speeds are `slow`, `medium` and `full`. Roles are `tune` and `validation`. Fractional MIDI pitches are allowed. Use `null` for timing-only attacks. Times must increase. Concert A defaults to 440 Hz.

1. `tools/evaluate-takes tune` runs only the tuning repetitions. It flags missing groups and duplicate WAV bytes.
2. After tuning, `tools/evaluate-takes freeze` fingerprints the source, scoring rules, labels and recordings in `frozen.json`. All six groups must be present.
3. `tools/evaluate-takes validate` checks the frozen inputs and evaluates the reserved recordings. It saves `validation.json` and refuses to replace an existing report. Use a fresh folder and new independent repetitions for a further evaluation. Pass the folder as the second argument to each command.

The closest onset within ±20 ms of each label wins, with shared boundaries assigned to the later label. A wrong pitch beyond half a semitone is counted separately from a missing onset. Precision is correct matches divided by detections. Recall is correct matches divided by labels. Median absolute timing error includes wrong-pitch matches. A missing denominator gives no estimate. These diagnostics are separate from practice history.

On 29 December the six real-take groups were skipped because no labelled guitar recordings were available. The command was tested using temporary single-tone WAV files.

### Follow-up on 29 December 2026

Logic reported that it was falling back to the Scarlett 4i4 USB for this session. The isolated test project had Stereo Out muted and input monitoring off. The AU showed idle with no active region. With a quiet ten-second 220 Hz region on the mono channel it showed A3 at zero cents around −58 dB, 120 BPM (75% of the exercise), 4/4 and the four-bar cycle from 0 to 16 QN. The note, neck and hand moved together. A cycle of sustained tone without new attacks correctly showed 30 missed targets. The synthetic result was kept out of the player's history.

Stopping cleared the active fret, position, level and tempo. With cycle off, Logic set to 112 BPM and the playhead moved manually to bar 3 beat 1, the AU showed ≈03.01, 112 BPM and 70%. It excluded the partial start from scoring. The ≈ identifies the estimate when the host omits the absolute bar number. The direct tempo change does not test Varispeed or meter transitions. The test project was closed without saving the temporary edits.

The installed AU also followed a long local score in the separate WebKit host. Its test injects the picker result and uses real processor callbacks. The private practice project was then built in Logic using the installed preset. Three imported MIDI regions run from bar 1 to the start of bar 51. The lead region is muted and both rhythm regions are enabled. A temporary second AU on the muted output followed playback near beat 2 in bars 1, 26 and 50 at 190 BPM. The score scrolled to the later phrases and showed the expected hand cues. This constant-meter passage has no repeats. The automated two-track fixture separately checks a repeat across a meter and tempo change. Reopening the project confirmed the same three regions, muted output and the practice preset on Audio 1. The native file picker in Logic and the live dry/bypass comparison remain unverified.

With Speed Only set to −30%, the original AU displayed 190 BPM and 100%. The Logic playhead advanced 31.2635 quarter notes over about 14.125 s, or 132.8 BPM. After installing the timing correction and reopening the saved project, the temporary AU displayed **133 BPM and 70%** during playback. A paced AudioToolbox test reported 112 BPM and 70% for a nominal 160 BPM. A simulated two-tempo test covered 10 s of project time in 14.286 s. The actual Logic test used a single project tempo. Each test-only output instance was removed or discarded and the saved project remains at the original tempo.

### Opening the local practice project

The saved version has one trainer on the mono Audio 1 strip. Its input is unassigned, monitoring and recording are off, and Stereo Out is muted. Select the Scarlett instrument channel you plugged into and confirm the Mac headphone output in Logic’s audio settings before unmuting Stereo Out at a low level. Add any pedals and amp after the trainer. The imported instrument patches are starting points. Use an active guitar track for clock updates. Logic can suspend an empty strip with monitoring disabled.

### Optional KVDB Audio pedals

For this Mac the order is dry mono guitar → Tornado Trainer → optional effects → amp and cabinet → Stereo Out. Try either Chainsaw Drive or Metal Contour for distortion. If using Black Choir for harmony, put it after the trainer and before distortion so both pitch trackers receive a clean signal. The practice project leaves the tone choice open.

With all three local Audio Units installed, `make verify-pedals` compares a pedal alone to a separate instance of the same pedal fed through the trainer. The test runs offline, with independent signals on left and right. On this Mac all three comparisons passed in mono and stereo at 44.1, 48 and 96 kHz. At 48 kHz the two distortion effects each reported 0.125 ms and Black Choir reported zero in its tested mode. Tornado Trainer reported zero added latency in every chain. These figures exclude audio hardware.
