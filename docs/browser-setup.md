# Practice in Chrome

Run `make web` and open the loopback address printed by Vite. Use the same address each time. Browser storage is specific to the hostname and port. The browser needs no Logic session. See [building locally](build.md) for the toolchain.

## First session

1. Open a local Guitar Pro, MusicXML or alphaTex score, or drop it on the page. Select your guitar part. The included original exercise is ready to use.
2. Open **Practice settings**. Set first and last bars in playback order. **Set solo** saves the full range for this revision. A second visit to the same written bar has its own entry. Choose **Full solo**, a one-bar or two-bar loop, or **Loop off** in the tab toolbar.
3. Pick a speed under **Guitar & sound**. The percentage scales every tempo segment. The slider sets the opening BPM. **Play tab** renders the selected file with the bundled alphaTab instruments. **Mute lead** leaves the tab and targets visible. With just one part, unmute it for a guide or turn on **Click**. The backing renderer supports up to ten minutes at the chosen speed. Rebuilding the backing after a tempo change pauses playback.
4. Use **4-beat count-in** for a lead-in, then play. Space toggles playback when focus is outside a control. Select a note to jump. Rewind to the start of the loop after a jump to begin a complete scored attempt.
5. Stop on a fretted note to set **Finger at cursor**. Use **Verified by you** for a checked choice. A suggestion can fill a gap. **From tab** clears the override. Changes are local to the score revision, track and occurrence. An open string needs no finger. A tie inherits the originating choice.

## Connect a guitar

Select **Start input** when ready. Chrome asks for permission. Pick the audio interface and its left or right channel. The meter and detector take the dry signal. The browser requests raw input and flags processing reported by the driver. Close other software monitoring that input if it produces a second sound. Use headphones and begin with monitoring off and a low output level. Turning off **Monitor** leaves detection active. **Stop input** releases capture.

The page shows the audio context sample rate and the browser's output delay estimate when available. The context requests interactive latency. Chrome chooses the buffer. Configure the interface in its own app if necessary. Check the [timing procedure](practice.md) after changing the setup. The eight-click test measures combined delay including the player's timing. Do not add the displayed output estimate to that correction.

### Scarlett input and Mac headphone output

Plug in the Mac headphones before starting. After **Start input**, choose the Scarlett under **Input** and the connected headphones under **Playback**. If Chrome reports only the default route, select the Mac headphones in macOS and leave **Playback** on **System default**. Confirm the displayed output before enabling **Monitor**.

The playback choice applies to the monitor, click and backing. Selecting another output stops playback and resets monitoring to muted. The page keeps the choice for playback after **Stop input** and resets to system default on reload. A failed explicit output stops audio. Check the connection, choose a working output and restart. This selection is local to the page.

Timing corrections are saved per input, channel, sample rate and playback endpoint. After a reload, select the same devices again to recall the offset. Chrome may change device IDs after site data or permissions are cleared. If Chrome reports ambiguous devices or you used an earlier build that keyed corrections by temporary group ID, confirm the timing once more. Earlier entries remain in the history. The new key stores a digest instead of the device names.

`make devices` prints the current Core Audio routes, sample rates, buffer sizes and reported hardware offsets without starting a stream. The setup check on 29 December found a Scarlett 4i4 USB with six inputs and the Mac mini speakers as output. Both reported 48 kHz and 512 frames. No headphone route was active during that check.

Chrome can expose fewer channels than Core Audio. For the first pair choose **1 · Left / mono** or **2 · Right**. The status shows the input channel, output label where available, context rate and estimated output latency. The page stops audio on a reported device change. Reconnect with **Start input** and check timing again. Use the eight-click exercise to estimate combined timing. A physical loopback or independent recording is needed to isolate round-trip delay from player timing.

## Amp and cabinet

The monitor path includes input gain, a 70 Hz high-pass filter, a four-times oversampled drive stage, bass, mid and treble filters, a cabinet and master level. The monitor starts muted on every connection. Amp bypass preserves the cabinet selection and master level.

Supply your own impulse responses. Keep them under ignored `content/ir/` with a local note of the cabinet, microphone, position, source and usage rights. Use one cabinet with matching capture levels and leading delays. Suggested positions are dynamic on axis, dynamic off axis and ribbon. Under **Load capture for**, select a position and use **Open IR** to load its capture. Repeat for the other positions, then choose Mic A and Mic B, switch on the cabinet and vary **Blend**. Zero selects A alone and 100 selects B alone.

Use decodable mono or stereo impulse files up to two seconds and 8 MB each. Silence or a failed decode leaves the previous response active. The cabinet stays bypassed until every position used in the mix has a capture. The selectors and controls are remembered. Each successfully loaded IR is stored in this browser on this device. It is restored when you start input. Choose its slot under **Load capture for** and select **Forget IR** to remove it. Site data also contains the saved tab and practice summaries, so use this per-slot control to keep those intact. The monitor applies short gain ramps during changes. Listening checks against the real cabinet captures are pending.

## Local data and checks

The last valid imported tab stays in IndexedDB. **Original study** forgets its saved bytes while preserving summaries. Practice settings and the versioned browser log use local storage. Neither scores nor input leave the page. Browser data is separate from the AU. Clearing site data removes it.

`make verify-browser` runs an isolated, muted Chrome session on loopback. It uses synthetic streams and the original exercise. It checks refusal and retry, channel changes, monitor state, device loss, file replacement, zoom, range restore, storage failure, responsive scrolling, backing duration, count-in, cabinet switching, calibration and complete scored passes at 60% and 100%. The output estimates in this test do not measure an interface. Physical latency, monitoring comfort and listening checks with a real instrument are outstanding.
