# StreamHdrFix

A Vencord plugin that fixes the washed-out / over-bright screen share you get when
Windows HDR is enabled.

## What it does

Discord streams can only carry SDR. When Windows HDR is on, Discord grabs the bright
HDR signal and encodes it as SDR without tone-mapping, so bright areas clip to white.

This plugin watches for you starting a screen share (Go Live or a call screen share),
turns Windows HDR **off** for the duration of the stream, and turns it back **on** the
moment you stop. Because Discord then captures plain SDR, your stream looks normal.

## Why not "keep HDR on and convert"?

That requires intercepting the actual captured frames, which is only possible on the
Vesktop client (where plugins can hook `getDisplayMedia`). On the regular Discord
desktop app the capture is native and a plugin can't touch it, so the reliable fix
here is to toggle HDR off while streaming.

## Settings

- **Turn HDR off while streaming** — master switch (default on).
- **Restore HDR when the stream ends** — default on.
- **Show a notification when HDR is toggled** — default on.

## Manual fallback

If auto-detection ever misses a stream, run `/hdr` in any chat to flip HDR manually.

## Requirements

- Windows 10 (2004+) or Windows 11, with an HDR-capable display.
- A Vencord build that includes this plugin (see the install guide in the parent README).
