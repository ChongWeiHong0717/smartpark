"use client";

import { useState } from "react";
import { SLOT_STATUS_LABEL, type SlotStatus } from "@/lib/booking/occupancy";
import type { Route } from "@/lib/map/route";
import type { Layout, SlotDraft } from "@/lib/map/types";
import { CarparkMapSvg, MapLegend } from "./map-svg";

/**
 * Read-only map where tapping a slot shows its route from the entry gate. Routes are computed
 * on the server. With `slotStatus`, slots are coloured by their live status.
 */
export function RoutePreview({
  layout,
  routes,
  title,
  slotStatus,
}: {
  layout: Layout;
  routes: Record<string, Route | null>;
  title: string;
  slotStatus?: Record<string, SlotStatus>;
}) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const selected = layout.slots.find((s) => s.key === selectedKey) ?? null;
  const route = selectedKey ? (routes[selectedKey] ?? null) : null;

  const describe = (s: SlotDraft) => {
    const status = slotStatus?.[s.key];
    const flags = [status && SLOT_STATUS_LABEL[status].toLowerCase(), s.isBuffer && "buffer", !status && s.isUnavailable && "unavailable"]
      .filter(Boolean)
      .join(", ");
    return `Slot ${s.label}${flags ? ` (${flags})` : ""}: show route`;
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-slate-600">Tap a slot to preview its route.</p>
      <CarparkMapSvg
        layout={layout}
        title={title}
        idPrefix="preview"
        route={route}
        selectedKey={selectedKey}
        onSlotSelect={(key) => setSelectedKey((current) => (current === key ? null : key))}
        slotLabel={describe}
        slotStatus={slotStatus}
      />
      <p className="min-h-5 text-sm text-slate-800" aria-live="polite">
        {selected
          ? `${route ? `Route to ${selected.label}: ${route.length - 1} steps from the entry gate.` : `No route from the entry gate to ${selected.label}.`}${
              slotStatus?.[selected.key] ? ` ${SLOT_STATUS_LABEL[slotStatus[selected.key]!]} now.` : ""
            }`
          : null}
      </p>
      <MapLegend showRoute showStatus={slotStatus !== undefined} />
    </div>
  );
}
