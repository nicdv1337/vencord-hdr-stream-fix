/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 nicdv
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { Logger } from "@utils/Logger";
import definePlugin, { OptionType, PluginNative } from "@utils/types";
import { UserStore, showToast } from "@webpack/common";

const Native = VencordNative.pluginHelpers.StreamHdrFix as PluginNative<typeof import("./native")>;

const logger = new Logger("StreamHdrFix");

const settings = definePluginSettings({
    autoDisable: {
        type: OptionType.BOOLEAN,
        description: "Turn Windows HDR off while you are streaming, then back on when you stop.",
        default: true
    },
    restoreOnEnd: {
        type: OptionType.BOOLEAN,
        description: "Restore HDR automatically when the stream ends.",
        default: true
    },
    showToasts: {
        type: OptionType.BOOLEAN,
        description: "Show a notification when HDR is toggled.",
        default: true
    }
});

// Screen-share stream keys for the current user that we are currently handling.
const activeStreams = new Set<string>();

function notify(text: string, error = false) {
    if (!settings.store.showToasts) return;
    showToast({ text: `StreamHdrFix: ${text}`, variant: error ? "critical" : "success" } as any);
}

async function onStreamChange(streamKey: string, starting: boolean) {
    if (!settings.store.autoDisable) return;
    if (typeof streamKey !== "string") return;
    if (!streamKey.endsWith(UserStore.getCurrentUser().id)) return;
    if (streamKey.startsWith("camera:")) return; // ignore webcam, only screen shares

    if (starting) {
        if (activeStreams.has(streamKey)) return;
        activeStreams.add(streamKey);
        if (activeStreams.size !== 1) return;
        try {
            const { disabled } = await Native.disableForStream();
            if (disabled.length) notify(`HDR off (${disabled.join(", ")}) so your stream looks normal`);
        } catch (e) {
            logger.error("Failed to turn HDR off", e);
            notify("Couldn't turn HDR off — check console", true);
        }
    } else {
        if (!activeStreams.delete(streamKey)) return;
        if (activeStreams.size !== 0 || !settings.store.restoreOnEnd) return;
        try {
            const { restored } = await Native.restoreHdr();
            if (restored.length) notify(`HDR restored (${restored.join(", ")})`);
        } catch (e) {
            logger.error("Failed to restore HDR", e);
            notify("Couldn't restore HDR — check console", true);
        }
    }
}

export default definePlugin({
    name: "StreamHdrFix",
    description: "Fixes washed-out / over-bright streams caused by Windows HDR by turning HDR off while you stream and back on when you stop.",
    authors: [{ name: "nicdv", id: 0n }],
    settings,

    flux: {
        STREAM_CREATE: d => void onStreamChange(d.streamKey, true),
        STREAM_DELETE: d => void onStreamChange(d.streamKey, false)
    },

    commands: [
        {
            name: "hdr",
            description: "Manually toggle Windows HDR (fallback if auto-detect misses a stream)",
            execute: async () => {
                try {
                    const { on, changed } = await Native.toggleHdr();
                    if (!changed.length) return { content: "No HDR-capable monitors found." };
                    return { content: on ? `HDR turned ON (${changed.join(", ")})` : `HDR turned OFF (${changed.join(", ")})` };
                } catch (e) {
                    logger.error("Manual HDR toggle failed", e);
                    return { content: "HDR toggle failed — see console (Ctrl+Shift+I)." };
                }
            }
        }
    ],

    async start() {
        activeStreams.clear();
        // Recover from a crash/reload that left HDR off mid-stream.
        Native.restoreHdr().catch(() => { });
        // Compile the native helper once in the background so the first stream is instant.
        Native.warmup().catch(() => { });
    },

    stop() {
        activeStreams.clear();
        Native.restoreHdr().catch(() => { });
    }
});
