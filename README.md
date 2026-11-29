# HDR Discord Stream Fix

A [Vencord](https://vencord.dev) plugin that fixes the **"my stream is super bright /
white / washed out"** problem you get when streaming on Discord while Windows HDR is
enabled.

`StreamHdrFix` automatically turns Windows HDR **off** when you start a screen share
and back **on** when you stop — so Discord captures normal SDR and your stream looks
the way it should.

---

## ⚡ Quick start (recommended)

1. Double-click **`install.bat`**.

The script checks that git / Node.js / pnpm are installed, clones Vencord, copies this
plugin in, builds it, and opens the Vencord installer.

2. In the installer window, select your Discord install and click **Install**.
3. Restart Discord, then enable **Settings → Vencord → Plugins → StreamHdrFix**.

> First run takes a few minutes (cloning + building Vencord). Re-running later is
> fast and safe — it just refreshes the plugin and rebuilds.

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

> After adding or changing `native.ts`, fully quit Discord (not just Ctrl+R) and
> reopen so the native helper loads.

---

## The problem

Windows HDR sends a much brighter, wide-gamut signal to your monitor. Discord's screen
share can only stream SDR, but when HDR is on it captures the HDR signal and encodes it
as SDR *without* tone-mapping — so anything bright clips to pure white and your friends
see a blown-out picture.

## The fix

`StreamHdrFix` listens for you starting a screen share (Go Live or a call share) and:

1. Turns Windows HDR **off**.
2. Restores HDR **on** when you stop.

It uses the Windows DisplayConfig API (the same one the Settings app uses), needs no
admin rights, and works per-monitor.

> **Why not "keep HDR on and convert"?** Properly re-toning HDR → SDR requires
> intercepting the captured frames, which is only possible on the **Vesktop** client.
> On the regular Discord desktop app the capture is native and plugins can't touch it,
> so toggling HDR off is the correct, reliable fix here.

---

## Usage

- Just start streaming. HDR turns off automatically (you'll see a toast) and comes
  back when you stop.
- Manual fallback: run `/hdr` in any chat to flip HDR by hand.
- Settings: Settings → Vencord → Plugins → StreamHdrFix.

## Notes & limitations

- **Your monitor drops to SDR while you stream** — that's the point; HDR can't reach
  Discord anyway. It comes back automatically when you stop.
- **First use compiles a tiny helper** once in the background; after that it's instant.
- **Exclusive-fullscreen HDR games** may briefly flicker/drop to SDR when the toggle
  fires (same as pressing Win+Alt+B). Borderless/windowed games switch smoothly.
- **Multiple monitors:** HDR is toggled on every HDR-capable monitor (a plugin can't
  reliably tell which one you're sharing on the regular Discord app).

## How it works

- `streamHdrFix/index.ts` (renderer) — listens to Discord's `STREAM_CREATE` /
  `STREAM_DELETE` events (filtered to your screen shares, ignoring the webcam) and
  calls the native side.
- `streamHdrFix/native.ts` (main process) — runs a small C# helper via PowerShell that
  reads/sets HDR through the Win32 `DisplayConfigGetDeviceInfo` /
  `DisplayConfigSetDeviceInfo` API, saving and restoring the original state on stream
  end or app quit.

## License

[GPL-3.0-or-later](LICENSE) — same as Vencord.
