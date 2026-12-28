# Epic 4 — Logic session: play along at any tempo

7 points. Ends with a Logic project whose bars match the tab, a backing track that follows the tempo you choose, and your own amp chain. After this epic the tool is usable for practice, even without note detection.

Tempo is always set in Logic. The plugin cannot set it.

---

## US-13 — A Logic project whose bars line up with the tab · 3 pts

*As a guitarist, I want the Logic project built from the tab, so that bar 57 in Logic is bar 57 in the tab and the backing follows any tempo.*

A MIDI backing track is used first because MIDI follows tempo exactly, with no time-stretching artefacts.

**Acceptance**
- `tools/tab2midi <tabfile>` writes a MIDI file with every track, the tempo map and the time signatures.
- Imported into Logic with tempo information, the project's bars match the tab's bars; the plugin cursor confirms it.
- `docs/logic-setup.md` describes the setup from an empty project.

| ID | Work packet | Pts |
|---|---|---|
| US-13.1 | `tools/tab2midi`: a Node script using alphaTab's MIDI generator. | 1 |
| US-13.2 | vitest: the fixture lick converts to a MIDI file with the expected tempo, time signature and note count. | 1 |
| US-13.3 | `docs/logic-setup.md`: import the MIDI file with its tempo, assign Logic instruments to drums, bass and rhythm guitar, mute the lead track or keep it as a guide, create the guitar audio track with Tornado Trainer first and the amp chain after it, set the buffer size for low latency. Manual check of bar alignment. | 1 |

---

## US-14 — I can practise at any tempo and see it as a percentage · 2 pts

*As a guitarist, I want to slow the song down and see how far I am from full speed, so that I can raise the tempo step by step.*

**Acceptance**
- The plugin shows the current tempo in BPM and as a percentage of the tab's original tempo at the playhead.
- The percentage is correct both when the project tempo is changed and when Logic's Varispeed (Speed Only) is used.
- The setup guide explains both ways of changing tempo and when to use which: project tempo for a single-tempo project, Varispeed when the song has a tempo map.

| ID | Work packet | Pts |
|---|---|---|
| US-14.1 | Read the original tempo map from the tab. Show BPM and percentage in the UI. vitest for the percentage at a given position. | 1 |
| US-14.2 | Manual check with Varispeed at −30 %. If the host does not report the changed tempo, derive the effective tempo from how far the position advances per audio block, with a Catch2 test. Add the tempo section to `docs/logic-setup.md`. | 1 |

---

## US-15 — I can play along with the original recording, slowed without changing pitch · 2 pts

*As a guitarist, I want the real Megadeth track as backing, so that I learn the solo against the sound I am aiming for.*

**Acceptance**
- The recording sits in the Logic project aligned to the tab's bars and follows tempo changes at original pitch.
- The recording's tuning offset from A4 = 440 Hz is measured and written down. Old tape recordings are sometimes a few cents off.

| ID | Work packet | Pts |
|---|---|---|
| US-15.1 | Extend `docs/logic-setup.md`: import the audio, align the first downbeat to the tab's bar 1, enable Flex and Follow so the region follows tempo (or use Varispeed Speed Only), add markers for solo start and end. Manual check: at 70 % the recording, MIDI backing and tab cursor stay together through the solo. | 1 |
| US-15.2 | Measure the recording's tuning offset on a sustained note with Logic's Tuner. Record it in the guide. If it is more than about 10 cents, note the A4 value to tune the guitar to; the plugin's reference pitch setting (US-18) takes the same value. | 1 |
