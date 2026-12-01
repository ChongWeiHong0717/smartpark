"use client";

import { useActionState } from "react";
import { Alert, Button } from "@/components/ui";
import { reportSlotAction } from "../actions";

/** Report that the assigned slot is occupied, with photos of the car's plate and the slot number. */
export function ReportForm({ reservationId, slotLabel, maxPhotos }: { reservationId: number; slotLabel: string; maxPhotos: number }) {
  const [state, action, pending] = useActionState(reportSlotAction, undefined);
  if (state?.ok) return <Alert tone="success">{state.message}</Alert>;
  const photoError = state?.errors?.photos?.[0];
  const descriptionError = state?.errors?.description?.[0];
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="reservationId" value={reservationId} />
      {state?.message ? <Alert>{state.message}</Alert> : null}
      <p className="text-sm text-slate-600">
        Another car is in slot {slotLabel}? Take photos that clearly show its plate and the slot number. You will be moved to a free
        slot at no charge, or refunded if none is free. If security approves the report, you receive compensation credit.
      </p>
      <div className="flex flex-col gap-1">
        <label htmlFor="photos" className="text-sm font-medium text-slate-700">
          Photos (1–{maxPhotos}, JPEG, PNG or WebP)
        </label>
        <input
          id="photos"
          name="photos"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          multiple
          required
          aria-invalid={photoError ? true : undefined}
          aria-describedby={photoError ? "photos-error" : undefined}
          className="text-sm text-slate-700 file:mr-3 file:rounded-lg file:border file:border-slate-300 file:bg-white file:px-3 file:py-2"
        />
        {photoError ? (
          <p id="photos-error" className="text-sm text-red-600">
            {photoError}
          </p>
        ) : null}
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="description" className="text-sm font-medium text-slate-700">
          What did you find? (optional)
        </label>
        <textarea
          id="description"
          name="description"
          maxLength={500}
          rows={3}
          aria-invalid={descriptionError ? true : undefined}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
        />
        {descriptionError ? <p className="text-sm text-red-600">{descriptionError}</p> : null}
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "Sending report…" : "Report occupied slot"}
      </Button>
    </form>
  );
}
