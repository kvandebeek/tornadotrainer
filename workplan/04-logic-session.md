# Epic 4 — Logic session: play along at any tempo

7 points. Ends with a Logic project whose bars match the tab, a backing track that follows the tempo you choose, and your own amp chain. After this epic the tool is usable for practice, even without note detection.

Tempo is always set in Logic. The plugin cannot set it.

---

## US-13 — A Logic project whose bars line up with the tab · 3 pts

*As a guitarist, I want the backing, tab and playhead to agree throughout the selected passage, including repeated bars.*

A MIDI backing track is used first because MIDI follows tempo exactly, with no time-stretching artefacts.

**Acceptance**
- `tools/tab2midi <tabfile>` exports the supplied parts, meter and tempo changes to a local MIDI file under `content/`. Where the file only contains the lead, the guide explains how to practise with a click.
- Import with tempo information. Check cursor and backing together at the first downbeat, after a repeat or meter change and at the last bar. Use the same playback order and offset as US-11.
- `docs/logic-setup.md` describes the setup from an empty project.

| ID | Work packet | Pts |
|---|---|---|
| US-13.1 | `tools/tab2midi`: a Node script using alphaTab's MIDI generator. | 1 |
| US-13.2 | Read back a MIDI export of an original fixture. Check track count, note count, tempo and meter events, and the tick of each visit to a repeated bar. | 1 |
| US-13.3 | `docs/logic-setup.md`: import the MIDI file with its tempo, assign Logic instruments to drums, bass and rhythm guitar, mute the lead track or keep it as a guide, create the guitar audio track with Tornado Trainer first and the amp chain after it, set the buffer size for low latency. Manual check of bar alignment. | 1 |

---

## US-14 — I can practise at any tempo and see it as a percentage · 2 pts

*As a guitarist, I want to slow the song down and see how far I am from full speed, so that I can raise the tempo step by step.*

**Acceptance**
- Show effective BPM and `100 × effective BPM / reference BPM` using the reference segment at the playhead. Keep unrounded values for the ladder. Missing or invalid reference tempo disables speed credit and explains why.
- Check project tempo changes and Logic’s Varispeed (Speed Only) against elapsed playback time. At 70 % a passage lasting ten seconds at full speed should last about 14.29 seconds, even across a tempo change.
- The setup guide explains both ways of changing tempo and when to use which: project tempo for a single-tempo project, Varispeed when the song has a tempo map.

| ID | Work packet | Pts |
|---|---|---|
| US-14.1 | Read the reference tempo map. Test both sides of a tempo change, a missing tempo, and constant 70 % playback over two different reference BPMs. | 1 |
| US-14.2 | Check Varispeed at −30 %. Compare the reported tempo with timed playback. Validate any fallback measurement over uninterrupted playback, excluding seeks, stops and wraps. If the speed cannot be established, show it as unknown. Record results in the setup guide. | 1 |

---

## US-15 — I can play along with the original recording, slowed without changing pitch · 2 pts

*As a guitarist, I want the real Megadeth track as backing, so that I learn the solo against the sound I am aiming for.*

**Acceptance**
- Align the supplied local recording to the same downbeat used in US-11. Verify at the start, middle and end of the range at 70 % and 100 %. Record and resolve drift before using that alignment in US-28.
- Measure the recording’s tuning offset from A4 = 440 Hz and persist the reference pitch locally. Keep the project, audio and alignment markers outside Git.

| ID | Work packet | Pts |
|---|---|---|
| US-15.1 | Document import, pickup-aware alignment, Flex & Follow or Varispeed Speed Only, and solo markers in `docs/logic-setup.md`. Check recording, MIDI backing and cursor together at both speeds. | 1 |
| US-15.2 | Measure a sustained pitch with Logic’s tuner. Record offset and A4 locally in `content/TAB-NOTES.md`. Document how to use that value in US-18. | 1 |
