# StreamHdrFix

A Vencord plugin that fixes the washed-out / over-bright screen share you get when
Windows HDR is enabled — **without turning HDR off**.

## What it does

Discord has had proper HDR → SDR tone-mapping for screen shares for years, but it's
locked behind hidden experiment flags. This plugin does no HDR processing of its own —
it simply enables every HDR / streaming experiment for you:

| Experiment | System | Setting |
| --- | --- | --- |
| **Go Live HDR** (`2026-02-go-live-hdr`) | Apex | Variant 1 |
| **HDR acc** — HDR accessibility setting (`2025-12-hdr-accessibility-setting`) | Apex | Variant 1 |
| **HDR Screen Capture** (`2021-06_hdr_screen_capture`) | Legacy | Treatment 1 |

With these on, Discord tone-maps the HDR capture itself, so HDR stays on and viewers
get a normal picture. The plugin re-applies the overrides every time Discord starts or
reconnects, so you never have to dig through the Experiments menu.

## Why not just use the Experiments menu?

You can — but the flags are hidden, and Discord sometimes resets experiment overrides
on updates or reconnects. This plugin flips them on automatically and keeps them on.

## Requirements

- Windows (or any OS) with an HDR display, and HDR enabled in Windows.
- A Vencord build that includes this plugin (see the install guide in the parent README).

> If a future Discord update removes or renames one of these experiments, just edit the
> `LEGACY_EXPERIMENTS` / `APEX_EXPERIMENTS` lists at the top of `index.ts`.

## AI disclaimer

This plugin was written with AI assistance. It's a small wrapper that only toggles
Discord's own experiment flags — it contains no custom HDR-processing logic. Review
`index.ts` if you want to verify exactly what it does.
