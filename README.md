# HDR Discord Stream Fix (Vencord plugin)

Fixes the "my stream is super bright / white / washed out" problem you get when
streaming on Discord while Windows HDR is enabled.

## The problem

Windows HDR sends a much brighter, wide-gamut signal to your monitor. Discord's
screen share can only stream SDR, but when HDR is on it captures the HDR signal and
encodes it as SDR *without* tone-mapping — so anything bright clips to pure white and
your friends see a blown-out picture.

## The fix (what this plugin does)

This plugin automatically:

1. Detects when **you** start a screen share (Go Live or a call share).
2. Turns Windows HDR **off**.
3. Restores HDR **on** when you stop.

Discord then captures normal SDR, so the stream looks the way it should. It uses the
Windows DisplayConfig API (the same thing the Settings app uses), so no admin rights
are needed and it works per-monitor.

> **Why not "keep HDR on and convert"?** Properly re-toning HDR → SDR requires
> intercepting the captured frames, which is only possible on the **Vesktop** client.
> On the regular Discord desktop app the capture is native and plugins can't touch it,
> so toggling HDR off is the correct, reliable fix here.

## Installation

This is a **custom Vencord plugin**, so you need a source build of Vencord. If you
already have one, skip to step 3.

1. **Install the prerequisites** — [git](https://git-scm.com/downloads),
   [Node.js](https://nodejs.org/en/download/), and [pnpm](https://pnpm.io/installation).
   Verify with:

   ```
   git --version
   node --version
   pnpm --version
   ```

2. **Clone Vencord** into a folder you'll remember:

   ```
   cd Documents
   git clone https://github.com/Vendicated/Vencord
   cd Vencord
   pnpm install --frozen-lockfile
   ```

3. **Copy the plugin in.** Create `src/userplugins` if it doesn't exist, then copy the
   `streamHdrFix` folder from this project into it:

   ```
   Vencord/src/userplugins/streamHdrFix/index.ts
   Vencord/src/userplugins/streamHdrFix/native.ts
   Vencord/src/userplugins/streamHdrFix/README.md
   ```

   (On Windows Explorer: open `Vencord\src`, make a `userplugins` folder, and drop the
   whole `streamHdrFix` folder inside.)

4. **Build Vencord:**

   ```
   cd Documents/Vencord
   pnpm build
   ```

5. **Patch your Discord install:**

   ```
   pnpm inject
   ```

   Pick the Discord install you use and patch it. Restart Discord.

6. **Enable it:** Settings → Vencord → Plugins → search **StreamHdrFix** → toggle it on.

> After adding or changing `native.ts`, fully quit Discord (not just Ctrl+R) and reopen
> it so the native helper loads.

## Usage

- Start streaming. HDR turns off automatically (you'll see a toast). Stop streaming and
  it turns back on.
- If you ever need to toggle it by hand, run `/hdr` in any chat.
- Settings are under Settings → Vencord → Plugins → StreamHdrFix.

## Notes & limitations

- **Your own monitor loses HDR while you stream.** That's the point — you can't send
  HDR to Discord anyway, so during a stream everything is SDR. It comes back when you
  stop.
- **First run takes a moment.** The plugin compiles a small C# helper the first time
  it's used (cached afterward). It pre-compiles in the background on plugin start, so
  the first stream should already be instant.
- **Fullscreen exclusive HDR games** may briefly flicker or drop to SDR when the toggle
  fires (same as pressing Win+Alt+B). Borderless/windowed games switch smoothly.
- **Multiple monitors:** HDR is toggled on every HDR-capable monitor, since a plugin
  can't reliably tell which one you're sharing on the regular Discord app.

## How it works

- `index.ts` (renderer): listens to Discord's `STREAM_CREATE` / `STREAM_DELETE` flux
  events (filtered to the current user and to screen shares, ignoring the webcam) and
  calls the native side.
- `native.ts` (main process): runs a small C# helper via PowerShell that reads and
  sets HDR through the Win32 `DisplayConfigGetDeviceInfo` / `DisplayConfigSetDeviceInfo`
  API, saving the original state and restoring it on stream end or app quit.
