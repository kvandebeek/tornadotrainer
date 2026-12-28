# Logic Pro setup

1. Follow the [build instructions](build.md). Run `make install` from the repository root to build, ad-hoc sign and copy **Tornado Trainer.component** to your own `~/Library/Audio/Plug-Ins/Components`. This replaces the development copy at that path. Reopen the host after updating the plug-in.
2. Run `make validate` and `make verify-audio`. If the first validation immediately after installation says it cannot find the component, give macOS time to register it and retry. The Audio Unit identifier is `aufx TnTr Kvda`.
3. In Logic, choose **Audio FX → Audio Units → KVDB Audio → Tornado Trainer** on a mono or stereo guitar channel, above the amp sim. Enable input monitoring on that track. Keep Logic in charge of tempo, playback and cycle.
4. To remove the development copy, close the host and move just `Tornado Trainer.component` out of the user Components folder.

## Checks on this Mac

The registered effect passed Apple’s AU validator. The separate AudioToolbox harness opened it without an editor, sent an impulse and an independent second channel at 48 kHz, and checked every output sample at sizes 1, 32, 63, 128, 256, 511 and 1024. Both mono and stereo were bit-identical with zero reported latency. Neither test requires a microphone or a connected guitar.

### Logic Pro 12.0, macOS 27.2.1, JUCE 8.0.18-security

On 28 December 2026 the embedded view loaded from the installed component with both web servers stopped. Logic listed the effect under KVDB Audio. The test project used a mono audio channel and Stereo Out with one instance on each. A local 220 Hz test signal on the track registered as A3 at zero cents around −58 dBFS with the output muted. The editor displayed 120 BPM, 4/4, playing state and a cycle of 0–16 quarter notes. The tab cursor, neck and finger diagram were visible. Five window reopenings and a full project close and reload completed. After reopening, the view again displayed the exercise, moving position and cycle off.

The bar display was marked approximate. The test did not establish exact bar numbering across meter changes. On a stopped track the LCD moved back to bar 1 while the last processed position was bar 4. The follow-up build clears stale transport fields and disables alignment after audio callbacks stop. The independent installed-editor check verifies idle and resume. Repeat this specific check in Logic with a live input.

The selected interface was unavailable. The monitored dry guitar and bypass listening check, comparison with the LCD during manual jumps and exact cycle boundaries, and real instrument pitch tests are still open.

## Practice screen

The default original exercise starts at the host's quarter-note position zero. Use **Set first downbeat here** at the first full bar to move it. A pickup precedes the anchor. Cycle bounds and the anchor are in quarter notes (QN). An approximate bar number has an ≈ prefix when the host omits the bar count or downbeat. A dash means information is unavailable. Before and after the score there is no active fret. When Logic suspends the channel, the display switches to **Idle**. Start playback or enable monitoring to refresh it.

**Open tab** reads a local Guitar Pro, MusicXML or alphaTex file for the current editor session. Choose a six-string guitar track with string and fret information in its first voice. The cursor follows the first voice. The hand shows the supplied fretting finger for a single note. Missing guidance reads **Unknown**. Chords stay visible in the score without a single-finger recommendation. File, alignment and zoom are temporary in this build.

For an independent editor check in a logged-in desktop session, run `make verify-editor` after installing. This opens two test windows with simulated host callbacks and compares the embedded WebKit results after reopening the first editor five times. It writes a screenshot to `build/editor.png`. No Logic project or audio interface is involved.

## Input and pitch

**Input** shows the peak across channels in the latest processed block. **Heard · L** shows the detected note and cents from A4 = 440 Hz. The detector listens to the mono input or the left channel of a stereo track. Put the dry guitar there, before distortion, harmony or the amp sim. This is a live monophonic reading. It does not identify a physical string, fret or finger, distinguish attacks or award a score.

The YIN detector uses roughly 27 ms of history and a 5 ms hop. It averages small groups of samples at higher input rates. A frame below −80 dBFS RMS or without a reliable period clears the reading. Tests cover each of 49 semitones from E2 through E6 at 44.1, 48 and 96 kHz with clean, harmonic-rich and weak-fundamental inputs, plus silence, seeded noise and reinitialization. The installed AU editor test feeds 440 and 110 Hz through independent instances. Tests with the actual dry guitar, bends and ringing strings remain open.
