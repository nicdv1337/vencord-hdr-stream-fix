/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 nicdv
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Logger } from "@utils/Logger";
import definePlugin from "@utils/types";
import { FluxDispatcher } from "@webpack/common";

const logger = new Logger("StreamHdrFix");

/*
 * Discord has had proper HDR -> SDR tone-mapping for screen shares for years, but it
 * ships behind hidden experiment flags. Enabling them makes Discord tone-map the HDR
 * capture itself, so HDR stays ON and viewers get a normal picture instead of a
 * washed-out / blown-out stream.
 *
 * Discord uses two experiment systems:
 *  - legacy "user" experiments  -> override via EXPERIMENT_OVERRIDE_BUCKET
 *  - new "apex" experiments     -> override via APEX_EXPERIMENT_OVERRIDE_CREATE
 */

// Legacy experiments: { id, bucket }  (bucket 1 = Treatment/Variant 1)
const LEGACY_EXPERIMENTS = [
    { id: "2021-06_hdr_screen_capture", bucket: 1 }, // HDR Screen Capture (older, may be retired)
] as const;

// Apex experiments: { name, variantId }  (variantId 1 = Variant 1)
const APEX_EXPERIMENTS = [
    { name: "2026-02-go-live-hdr", variantId: 1 },              // Go Live HDR
    { name: "2025-12-hdr-accessibility-setting", variantId: 1 }, // HDR acc (HDR accessibility setting)
] as const;

function applyOverrides(enabled: boolean) {
    for (const exp of LEGACY_EXPERIMENTS) {
        try {
            FluxDispatcher.dispatch({
                type: "EXPERIMENT_OVERRIDE_BUCKET",
                experimentId: exp.id,
                experimentBucket: enabled ? exp.bucket : -1,
            });
        } catch (e) {
            logger.error("Failed to override experiment", exp.id, e);
        }
    }

    for (const exp of APEX_EXPERIMENTS) {
        try {
            FluxDispatcher.dispatch({
                type: "APEX_EXPERIMENT_OVERRIDE_CREATE",
                experimentName: exp.name,
                variantId: enabled ? exp.variantId : -1,
            });
        } catch (e) {
            logger.error("Failed to override apex experiment", exp.name, e);
        }
    }
}

export default definePlugin({
    name: "StreamHdrFix",
    description: "Enables Discord's hidden HDR tone-mapping experiments so your screen share isn't washed out or blown out — without turning Windows HDR off.",
    authors: [{ name: "nicdv", id: 0n }],

    start() {
        applyOverrides(true);
    },

    stop() {
        applyOverrides(false);
    },

    // Experiment assignments can be reset when Discord reconnects, so re-apply there.
    flux: {
        CONNECTION_OPEN: () => applyOverrides(true),
    },
});
