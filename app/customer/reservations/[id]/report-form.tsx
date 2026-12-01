"use client";

import { useActionState } from "react";
import { Alert, Button, inputClass } from "@/components/ui";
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
      <p className="text-sm text-muted">
        Another car is in slot {slotLabel}? Take photos that clearly show its plate and the slot number. You will be moved to a free
        slot at no charge, or refunded if none is free. If security approves the report, you receive compensation credit.
      </p>
      <div className="flex flex-col gap-1">
        <label htmlFor="photos" className="text-sm font-medium text-fg">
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
          className="rounded-xl border border-dashed border-line-strong bg-surface-2/50 p-3 text-sm text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-accent file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-accent-fg hover:file:bg-accent-hover"
        />
        {photoError ? (
          <p id="photos-error" className="text-sm text-danger">
            {photoError}
          </p>
        ) : null}
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="description" className="text-sm font-medium text-fg">
          What did you find? (optional)
        </label>
        <textarea
          id="description"
          name="description"
          maxLength={500}
          rows={3}
          aria-invalid={descriptionError ? true : undefined}
          className={inputClass}
        />
        {descriptionError ? <p className="text-sm text-danger">{descriptionError}</p> : null}
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "Sending report…" : "Report occupied slot"}
      </Button>
    </form>
  );
}
