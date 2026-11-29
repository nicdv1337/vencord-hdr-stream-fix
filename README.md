# HDR Discord Stream Fix

A [Vencord](https://vencord.dev) plugin that fixes the **"my stream is super bright /
white / washed out"** problem you get when streaming on Discord while Windows HDR is
enabled — **without turning HDR off**.

Discord already has proper HDR → SDR tone-mapping for screen shares; it's just hidden
behind experiment flags. `StreamHdrFix` flips those flags on for you and keeps them on.
It does **no HDR processing of its own** — it just automates enabling Discord's own
built-in HDR / streaming experiments, so you don't have to dig through hidden menus.

---

## ⚡ Quick start

1. Double-click **`install.bat`**.

The script checks that git / Node.js / pnpm are installed, clones Vencord, copies this
plugin in, builds it, and opens the Vencord installer.

2. In the installer window, select your Discord install and click **Install**.
3. Restart Discord, then enable **Settings → Vencord → Plugins → StreamHdrFix**.

> First run takes a few minutes (cloning + building Vencord). Re-running later is
> fast and safe.

---

## Manual install (advanced / already have a Vencord build)

1. Install [git](https://git-scm.com/downloads), [Node.js](https://nodejs.org), and
   [pnpm](https://pnpm.io/installation).

2. Get Vencord (skip if you already have it):

   ```
   git clone https://github.com/Vendicated/Vencord
   cd Vencord
   pnpm install --frozen-lockfile
   ```

3. Copy the `streamHdrFix` folder into `Vencord/src/userplugins/` (create
   `userplugins` if it doesn't exist).

4. Build and patch Discord:

   ```
   pnpm build
   pnpm inject
   ```

5. Restart Discord and enable **StreamHdrFix** in Vencord → Plugins.

---

## The problem

Windows HDR sends a much brighter, wide-gamut signal to your monitor. Discord's screen
share can only stream SDR, but when HDR is on it captures the HDR signal and encodes it
as SDR *without* tone-mapping — so bright areas clip to pure white and your friends see
a blown-out picture.

## The fix

Discord has a built-in HDR → SDR tone-mapper, but it's gated behind hidden experiment
flags. You *can* flip these on by hand through Vencord's Experiments menu — this plugin
just does it automatically, so you don't have to, and re-applies them if Discord resets
them. It turns on **every experiment related to HDR and streaming**:

| Experiment | Setting |
| --- | --- |
| **Go Live HDR** | Variant 1 |
| **HDR acc** (HDR accessibility setting) | Variant 1 |
| **HDR Screen Capture** | Treatment 1 |

The plugin re-applies these overrides every time Discord starts or reconnects, so HDR
stays on and the stream looks right.

> These are unreleased Discord experiments. They've worked for years but aren't an
> official setting — if a Discord update removes or renames one, the plugin can be
> updated (the lists live at the top of `index.ts`).

## Usage

Just enable the plugin. That's it — the overrides apply automatically on launch and on
reconnect. To verify, start a screen share and check that the preview/stream is no
longer blown out.

## How it works

- `streamHdrFix/index.ts` — on start (and on reconnect), dispatches Discord's
  `EXPERIMENT_OVERRIDE_BUCKET` (legacy) and `APEX_EXPERIMENT_OVERRIDE_CREATE` (apex)
  Flux actions to force the HDR experiments to their "Variant 1" treatment.
- No native code, no PowerShell, no admin rights — it's a pure renderer-side override.

## AI disclaimer

This plugin and its documentation were written with AI assistance. It's a small wrapper
that only toggles Discord's own experiment flags — it contains no custom HDR-processing
logic. Review the source (`streamHdrFix/index.ts`) if you want to verify exactly what it
does.

## License

[GPL-3.0-or-later](LICENSE) — same as Vencord.
