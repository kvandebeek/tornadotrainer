# Tornado Trainer design preview

Open [index.html](index.html) locally in a browser. It works offline without a build or installation. GitHub displays the source, so the two previews below are also available as screenshots.

This is a silent, interactive mockup. **Solo study 01** is an original four-bar exercise. The practice log and note detections are simulated and reset on reload. The preview has no audio processing, microphone access or Logic connection.

## Logic Pro

![Logic layout with tablature, maple fingerboard, suggested finger, accuracy and tempo ladder](logic.png)

Select a note to inspect the suggested position without moving Logic’s simulated transport. The **tab number is the fret**. The **number on the neck is the finger**. Amber marks the current position. The outlined marker previews the next one when there is room. The hand shows both recommendations by name.

| 1 | 2 | 3 | 4 |
|---|---|---|---|
| Index | Middle | Ring | Little |

For example, the highlighted note above uses the index finger at fret 8 on the second string. The following hammer-on uses the ring finger at fret 10. The exercise supplies these choices. Guitar audio alone cannot tell which finger the player used.

Select **Bar 2 · Bend 42¢ flat** to inspect the error, or choose a pass in **History**. **Fretboard** hides the neck and keeps a text cue. The expand control hides the lower panels for focused practice.

## Browser

![Browser layout with playback, tempo controls and simulated amp, cabinet and microphones](browser.png)

Choose **Browser**, select a loop and press play. Try a slower speed, follow the cursor and use the restart control to start a complete pass. Only complete simulated passes appear in the session history. The monitor, amp, cabinet and microphone controls illustrate the proposed interactions without producing sound.

## Visual references

- The [supplied screenshots](../Instagramexamples/) informed the six-string tab, lit position and hand cue. The neck is drawn horizontally to align with the tab and leave space for the hand and practice feedback.
- The [Ibanez RG652AHMFX product page](https://www.ibanez.com/usa/products/detail/rg652ahmfx_00_02.html) and [factory photograph](https://www.ibanez.com/common/product_artist_file/file/p_region_RG652AHMFX_NGB_00_02.png) supplied the fixed-bridge RG reference. The drawing uses a bound birdseye maple fingerboard, black dot inlays, a 648 mm scale and a taper from 43 mm at the nut to 58 mm at fret 24. The camera and cue sizes favour legibility.
- [US-04](../workplan/01-correct-tablature.md) records suggested fingerings. [US-22](../workplan/06-comparison.md) keeps them independent of scoring. [US-33](../workplan/07-practice.md) covers the visual guide in the finished trainer.
