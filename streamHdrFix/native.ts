/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 nicdv
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { execFile, execFileSync } from "child_process";
import type { IpcMainInvokeEvent } from "electron";
import { app } from "electron";
import { existsSync, mkdirSync, writeFileSync } from "fs";
import { join } from "path";

const IS_WIN = process.platform === "win32";

// Bump this whenever HELPER_CS changes so a stale compiled DLL is never reused.
const HELPER_VERSION = 1;

/**
 * A tiny C# helper that talks to the Windows DisplayConfig API to read and set
 * per-monitor HDR. It is compiled once by PowerShell's Add-Type and cached as a
 * DLL, then loaded on every call (no recompile).
 *
 * Info types used (wingdi.h, DISPLAYCONFIG_DEVICE_INFO_TYPE):
 *   1  GET_SOURCE_NAME           -> "\\.\DISPLAY1" style names
 *   9  GET_ADVANCED_COLOR_INFO   -> pre-24H2 HDR state
 *   10 SET_ADVANCED_COLOR_STATE  -> pre-24H2 HDR toggle
 *   15 GET_ADVANCED_COLOR_INFO_2 -> 24H2+ HDR state
 *   16 SET_HDR_STATE             -> 24H2+ HDR toggle
 */
const HELPER_CS = String.raw`
using System;
using System.Runtime.InteropServices;
using System.Text;

public static class HdrToggle
{
    [StructLayout(LayoutKind.Sequential)] public struct LUID { public uint LowPart; public int HighPart; }

    [StructLayout(LayoutKind.Sequential)] public struct PATH_SOURCE_INFO { public LUID adapterId; public uint id; public uint modeInfoIdx; public uint statusFlags; }
    [StructLayout(LayoutKind.Sequential)] public struct RATIONAL { public uint Numerator; public uint Denominator; }
    [StructLayout(LayoutKind.Sequential)] public struct PATH_TARGET_INFO {
        public LUID adapterId; public uint id; public uint modeInfoIdx; public uint outputTechnology;
        public uint rotation; public uint scaling; public RATIONAL refreshRate; public uint scanLineOrdering;
        public int targetAvailable; public uint statusFlags;
    }
    [StructLayout(LayoutKind.Sequential)] public struct PATH_INFO { public PATH_SOURCE_INFO sourceInfo; public PATH_TARGET_INFO targetInfo; public uint flags; }
    [StructLayout(LayoutKind.Sequential, Size = 64)] public struct MODE_INFO { public uint infoType; public uint id; public LUID adapterId; }

    [StructLayout(LayoutKind.Sequential)] public struct HEADER { public int type; public uint size; public LUID adapterId; public uint id; }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    public struct SOURCE_NAME { public HEADER header; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string viewGdiDeviceName; }
    [StructLayout(LayoutKind.Sequential)] public struct COLOR_INFO { public HEADER header; public uint value; public int colorEncoding; public uint bitsPerColorChannel; }
    [StructLayout(LayoutKind.Sequential)] public struct COLOR_INFO_2 { public HEADER header; public uint value; public int colorEncoding; public uint bitsPerColorChannel; public int activeColorMode; }
    [StructLayout(LayoutKind.Sequential)] public struct SET_STATE { public HEADER header; public uint value; }

    [DllImport("user32.dll")] static extern int GetDisplayConfigBufferSizes(uint flags, out uint numPaths, out uint numModes);
    [DllImport("user32.dll")] static extern int QueryDisplayConfig(uint flags, ref uint numPaths, [Out] PATH_INFO[] paths, ref uint numModes, [Out] MODE_INFO[] modes, IntPtr topology);
    [DllImport("user32.dll", EntryPoint = "DisplayConfigGetDeviceInfo")] static extern int GetName(ref SOURCE_NAME r);
    [DllImport("user32.dll", EntryPoint = "DisplayConfigGetDeviceInfo")] static extern int GetColor(ref COLOR_INFO r);
    [DllImport("user32.dll", EntryPoint = "DisplayConfigGetDeviceInfo")] static extern int GetColor2(ref COLOR_INFO_2 r);
    [DllImport("user32.dll", EntryPoint = "DisplayConfigSetDeviceInfo")] static extern int SetState(ref SET_STATE r);

    static HEADER Hdr(int type, Type t, LUID a, uint id) {
        HEADER h; h.type = type; h.size = (uint)Marshal.SizeOf(t); h.adapterId = a; h.id = id; return h;
    }

    static PATH_INFO[] Paths() {
        uint np, nm;
        int err = GetDisplayConfigBufferSizes(2 /* QDC_ONLY_ACTIVE_PATHS */, out np, out nm);
        if (err != 0) throw new Exception("GetDisplayConfigBufferSizes " + err);
        var paths = new PATH_INFO[np]; var modes = new MODE_INFO[nm];
        err = QueryDisplayConfig(2, ref np, paths, ref nm, modes, IntPtr.Zero);
        if (err != 0) throw new Exception("QueryDisplayConfig " + err);
        Array.Resize(ref paths, (int)np);
        return paths;
    }

    static string Esc(string s) { return (s ?? "").Replace("\\", "\\\\").Replace("\"", "\\\""); }

    // JSON array: [{ name, adapterLow, adapterHigh, targetId, supported, on }]
    public static string Query()
    {
        var sb = new StringBuilder("[");
        bool first = true;
        foreach (var p in Paths())
        {
            var t = p.targetInfo; var s = p.sourceInfo;

            var name = new SOURCE_NAME(); name.header = Hdr(1, typeof(SOURCE_NAME), s.adapterId, s.id);
            if (GetName(ref name) != 0) continue;

            bool supported = false, on = false;
            var c2 = new COLOR_INFO_2(); c2.header = Hdr(15, typeof(COLOR_INFO_2), t.adapterId, t.id);
            if (GetColor2(ref c2) == 0) {
                supported = (c2.value & (1u << 4)) != 0;   // highDynamicRangeSupported
                on = c2.activeColorMode == 2;              // DISPLAYCONFIG_ADVANCED_COLOR_MODE_HDR
            } else {
                var c = new COLOR_INFO(); c.header = Hdr(9, typeof(COLOR_INFO), t.adapterId, t.id);
                if (GetColor(ref c) == 0) {
                    supported = (c.value & 1u) != 0;       // advancedColorSupported
                    on = (c.value & 2u) != 0;              // advancedColorEnabled
                }
            }

            if (!first) sb.Append(","); first = false;
            sb.AppendFormat(System.Globalization.CultureInfo.InvariantCulture,
                "{{\"name\":\"{0}\",\"adapterLow\":{1},\"adapterHigh\":{2},\"targetId\":{3},\"supported\":{4},\"on\":{5}}}",
                Esc(name.viewGdiDeviceName), t.adapterId.LowPart, t.adapterId.HighPart, t.id,
                supported ? "true" : "false", on ? "true" : "false");
        }
        return sb.Append("]").ToString();
    }

    // Returns 0 on success, otherwise the Win32 error from the last attempt.
    public static int Set(uint adapterLow, int adapterHigh, uint targetId, bool enable)
    {
        LUID a; a.LowPart = adapterLow; a.HighPart = adapterHigh;
        var r = new SET_STATE(); r.value = enable ? 1u : 0u;
        r.header = Hdr(16, typeof(SET_STATE), a, targetId);      // 24H2+: SET_HDR_STATE
        int err = SetState(ref r);
        if (err == 0) return 0;
        r.header = Hdr(10, typeof(SET_STATE), a, targetId);      // older: SET_ADVANCED_COLOR_STATE
        return SetState(ref r);
    }
}
`;

function helperPaths() {
    const dir = join(app.getPath("userData"), "StreamHdrFix");
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    const cs = join(dir, `HdrHelper-v${HELPER_VERSION}.cs`);
    const dll = join(dir, `HdrHelper-v${HELPER_VERSION}.dll`);
    if (!existsSync(cs)) writeFileSync(cs, HELPER_CS, "utf8");
    return { cs, dll };
}

const psLiteral = (s: string) => "'" + s.replace(/'/g, "''") + "'";

function psArgs(body: string) {
    const { cs, dll } = helperPaths();
    const script = [
        "$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'",
        `$cs = ${psLiteral(cs)}; $dll = ${psLiteral(dll)}`,
        "if (-not (Test-Path $dll)) { Add-Type -Path $cs -OutputAssembly $dll -OutputType Library }",
        "Add-Type -Path $dll",
        body
    ].join("\n");
    return ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64")];
}

function runPs(body: string): Promise<string> {
    return new Promise((resolve, reject) => {
        execFile("powershell.exe", psArgs(body), { windowsHide: true, timeout: 90000 }, (err, stdout, stderr) => {
            if (err) reject(new Error((stderr || err.message).trim()));
            else resolve(stdout.trim());
        });
    });
}

export interface DisplayInfo {
    name: string;
    adapterLow: number;
    adapterHigh: number;
    targetId: number;
    supported: boolean;
    on: boolean;
}

export async function getState(_event: IpcMainInvokeEvent): Promise<DisplayInfo[]> {
    if (!IS_WIN) return [];
    return JSON.parse(await runPs("[HdrToggle]::Query()") || "[]");
}

async function setOne(d: { adapterLow: number; adapterHigh: number; targetId: number }, on: boolean): Promise<void> {
    const low = Math.trunc(Number(d.adapterLow));
    const high = Math.trunc(Number(d.adapterHigh));
    const target = Math.trunc(Number(d.targetId));
    if (![low, high, target].every(Number.isFinite)) throw new Error("bad display id");
    const flag = on ? "$true" : "$false";
    const code = (await runPs(`[HdrToggle]::Set([uint32]${low}, [int]${high}, [uint32]${target}, ${flag})`)) || "failed";
    if (code !== "0") throw new Error(`HDR toggle failed (${code})`);
}

interface SavedMonitor { adapterLow: number; adapterHigh: number; targetId: number; name: string; }

// Monitors that were ON before we turned HDR off. Lives in the main process so a
// renderer reload can't lose it, and so we can restore on app quit.
let saved: SavedMonitor[] = [];

const sameDisplay = (a: { adapterLow: number; adapterHigh: number; targetId: number }, b: { adapterLow: number; adapterHigh: number; targetId: number }) =>
    a.adapterLow === b.adapterLow && a.adapterHigh === b.adapterHigh && a.targetId === b.targetId;

/** Turn HDR off on every monitor that currently has it on, remembering which ones we changed. */
export async function disableForStream(_event: IpcMainInvokeEvent): Promise<{ disabled: string[] }> {
    if (!IS_WIN) return { disabled: [] };
    const displays = await getState(_event);
    const disabled: string[] = [];
    for (const d of displays) {
        if (!d.supported || !d.on) continue;
        if (!saved.some(s => sameDisplay(s, d))) saved.push({ adapterLow: d.adapterLow, adapterHigh: d.adapterHigh, targetId: d.targetId, name: d.name });
        await setOne(d, false);
        disabled.push(d.name);
    }
    return { disabled };
}

/** Restore every monitor we turned off, back to on. */
export async function restoreHdr(_event: IpcMainInvokeEvent): Promise<{ restored: string[] }> {
    if (!IS_WIN) return { restored: [] };
    const toRestore = saved;
    saved = [];
    const restored: string[] = [];
    for (const d of toRestore) {
        await setOne(d, true);
        restored.push(d.name);
    }
    return { restored };
}

/** Manual flip for the /hdr command: if anything is on, turn everything off; else turn HDR on. */
export async function toggleHdr(_event: IpcMainInvokeEvent): Promise<{ on: boolean; changed: string[] }> {
    if (!IS_WIN) return { on: false, changed: [] };
    const displays = await getState(_event);
    const anyOn = displays.some(d => d.supported && d.on);
    if (anyOn) {
        const { disabled } = await disableForStream(_event);
        return { on: false, changed: disabled };
    }
    const changed: string[] = [];
    saved = [];
    for (const d of displays) {
        if (!d.supported || d.on) continue;
        await setOne(d, true);
        changed.push(d.name);
    }
    return { on: true, changed };
}

/** Compile the C# helper once up front (in the background) so the first stream is instant. */
export function warmup(_event: IpcMainInvokeEvent): Promise<void> {
    if (!IS_WIN) return Promise.resolve();
    try {
        if (existsSync(helperPaths().dll)) return Promise.resolve();
    } catch { }
    return getState(_event).then(() => undefined).catch(() => { });
}

// Safety net: if Discord quits while a stream is active, put HDR back.
if (IS_WIN) {
    app.on("will-quit", () => {
        const body = saved.map(d => `[HdrToggle]::Set([uint32]${d.adapterLow}, [int]${d.adapterHigh}, [uint32]${d.targetId}, $true)`).join("\n");
        if (!body) return;
        try {
            const { cs, dll } = helperPaths();
            const script = [
                "$ErrorActionPreference = 'SilentlyContinue'",
                `$cs = ${psLiteral(cs)}; $dll = ${psLiteral(dll)}`,
                "if (-not (Test-Path $dll)) { Add-Type -Path $cs -OutputAssembly $dll -OutputType Library }",
                "Add-Type -Path $dll",
                body
            ].join("\n");
            execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64")], { windowsHide: true, timeout: 10000 });
        } catch { }
    });
}
