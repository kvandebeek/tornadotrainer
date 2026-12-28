# Logic Pro setup

1. Follow the [build instructions](build.md). Run `make install` from the repository root to build, ad-hoc sign and copy **Tornado Trainer.component** to your own `~/Library/Audio/Plug-Ins/Components`. This replaces the development copy at that path. Reopen the host after updating the plug-in.
2. Run `make validate` and `make verify-audio`. If the first validation immediately after installation says it cannot find the component, give macOS time to register it and retry. The Audio Unit identifier is `aufx TnTr Kvda`.
3. In Logic, choose **Audio FX → Audio Units → KVDB Audio → Tornado Trainer** on a mono or stereo guitar channel, above the amp sim. Enable input monitoring on that track. Keep Logic in charge of tempo, playback and cycle.
4. To remove the development copy, close the host and move just `Tornado Trainer.component` out of the user Components folder.

## Checks on this Mac

The registered effect passed Apple’s AU validator. The separate AudioToolbox harness opened it without an editor, sent an impulse and an independent second channel at 48 kHz, and checked every output sample at sizes 1, 32, 63, 128, 256, 511 and 1024. Both mono and stereo were bit-identical with zero reported latency. Neither test requires a microphone or a connected guitar.

Pending in Logic Pro 12.0 on macOS 27.2.1 with JUCE 8.0.18-security

- Compare monitored guitar with bypass before the amp sim. Test mono and stereo.
- Check time, tempo, play state, cycle, seeks and wraps against the LCD. Record which position fields the host supplies.
- Open two instances on different tracks, close and reopen the editor five times, then save and reload a test project. Check for cross-talk, stale values or a blank view with the development server stopped.
