# How a practice pass works

Use the [Logic AU](logic-setup.md) or [Chrome](browser-setup.md). The detector reads one dry guitar channel. Give it a clean signal before your pedals. A score describes a suggested position. The detector cannot tell which string, fret or finger you used.

## Set up timing

Open **Practice settings** and enter concert A in Hz. The default is 440. Set a positive offset for late detections, negative for early ones. A correction of +25 ms subtracts 25 ms from every onset and pitch update. Durations stay unchanged.

For the guided test, start playback in 4/4 with the click on, no cycle and a steady tempo of 60–150 BPM. Leave at least 14 quarter notes before the end. In the AU, turn on Logic’s metronome. Select **Calibrate**, wait for the indicated beat, then play eight short muted strikes, one per click. Check the proposed median and the spread from the earliest to the latest. Adjust the proposal or retry. **Accept** applies it and **Cancel** retains the old value. Missed or doubled clicks invalidate the proposal. Testing your own playing also measures any tendency to rush or drag.

The AU keys the correction by host sample rate and maximum block size. Logic does not identify the physical interface through this bridge. Repeat the test after changing the device or signal path. Chrome separates inputs by reported device, channel, sample rate and available output identity.

## Read the feedback

- Green checkmarks indicate hits. The signed number is the corrected error in milliseconds. A left mark is early and a right mark late. A dot means within **On time**, initially ±20 ms. That setting changes only the display.
- Red crosses indicate the wrong pitch or a failed gesture. The detail strip shows the detected note and a possible fret when it can be inferred. For gestures, ♭ means flat, ♯ means sharp and … means incomplete. Grey dashes show misses. Orange plus signs show extra attacks.
- Each target has a window extending half the nearer neighbouring interval on each side, capped at 80 ms. A shared midpoint belongs to the later attack. A window never extends beyond a pass. A second pick in an occupied window counts as an extra.
- Ties and unpicked slide destinations extend the original gesture. Hammer-ons and pull-offs have distinct targets. Bends, releases and slides require ordered settled pitches within 30 cents. Dead notes and harmonics are timing only. Either pitch can satisfy a double stop. The summary counts the group once.

## Progress

Start before or at the range boundary. The scored range is the intersection of the saved solo and the current loop. A partial start, seek, early stop, lost clock or queue overflow cancels that attempt. Keep the AU editor open while practising. A suspended host can interrupt the last pending pass. **Review** shows recent results and errors per bar. The most troublesome bar appears in the summary.

A clean pass requires every target and no extras. Accuracy is hits divided by targets, so 100% accuracy with an extra still breaks a streak. Credited speed uses the lowest unrounded ratio of effective to reference tempo in the pass. The [Logic timing check](logic-setup.md#how-to-read-tempo) accounts for Speed Only. An AU pass without a stable measurement retains visual feedback but earns no ladder credit. A missing reference disables speed credit. Verify the tempo map on imported files, since some formats or importers can supply a default.

The ladder starts at 50% and advances in steps of five percentage points. Three successive clean scored passes at or above a step clear it. A slower or failed pass breaks the streak for that step. Earlier cleared steps remain cleared. **Mastered** requires three consecutive qualifying passes at 100% or above over the full saved range. A shorter loop has separate history.

Each host keeps a separate versioned log. A group includes the score revision, track, unfolded tick range, tuning reference, offset and audio setup. The AU stores summaries in `~/Library/Application Support/TornadoTrainer/log.json` in its host environment. A score path is kept in project settings and approved local file links live alongside the log. History contains no audio or score bytes. Preserve a damaged log before trying to recover it. The application leaves unrecognised data in place and warns if a save fails.

## Evidence and limits

The detector checks five-millisecond blocks. It gates near −65 dBFS peak, rejects sub-10 ms glitches, waits for approximately 30–45 ms of evidence and accepts pitch confidence of at least 0.90. The event keeps the original onset. Sustained changes can represent a slide, vibrato or several attacks. Very fast legato, a repeated pick with almost no separation, heavy noise and two ringing strings remain difficult. Do not use this score as proof of the physical fingering or technique.

On the original four-bar exercise, both native and WebAssembly tests matched 30 of 30 targets with no extras at 60% and 100%. Changing one ordinary attack yielded one wrong note. In a separate synthetic stress test, 160 of 160 attacks were detected and matched at each speed. Both precision and recall were 100% on that controlled test. The browser automation also ran the original exercise through a live AudioWorklet. The installed AU test separately verified a partial pass with two hits, a wrong pitch and a miss. The AudioToolbox host looped quarter notes 4–8, checked the next finger before the wrap and the current finger after it, then restored 442 Hz and 125% zoom in another instance from the saved AU state. Real dry takes were unavailable, so real-guitar precision, recall and onset error are unmeasured.
