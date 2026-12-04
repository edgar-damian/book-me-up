import { useEffect, useState, type ReactNode } from "react";
import type { MyAppointment } from "~/models/dashboard";
import { LONG_DAY, TIME, fmtInstant } from "~/widgets/BookingFlow/shared";
import { IconCheck, IconCopy, IconMail, IconPhone, displayPhone } from "~/widgets/kit";
import { STATUS, money } from "~/widgets/Dashboard/appointments";
import { SHEET_BUTTON, Sheet } from "~/widgets/Dashboard/sheet";

/* One booking in full, opened from its row in the week by ?booking=. It reads the
   week the loader already has, with every time on the shop's clock. View-only: a
   request is still answered from its row. */

const CONTACT_LINK = "inline-flex min-h-11 items-center gap-2 text-body-sm text-primary-text";
const STAMP: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" };

/** One label and its value. */
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 py-3 first:pt-0 last:pb-0">
      <dt className="text-caption text-ink-muted">{label}</dt>
      <dd className="min-w-0 break-words text-body-sm text-ink">{children}</dd>
    </div>
  );
}

const notProvided = <span className="text-ink-muted">Not provided</span>;

/**
 * Copies `text`, then shows a check for a moment. Without clipboard access, as over
 * plain HTTP, a press does nothing.
 */
function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={copy}
        aria-label={label}
        className="grid size-11 shrink-0 place-items-center rounded-md text-ink transition-colors duration-120 ease-standard hover:bg-hover-wash active:bg-press-wash"
      >
        {copied ? <IconCheck className="size-4" /> : <IconCopy className="size-4" />}
      </button>
      <span role="status" className="sr-only">
        {copied ? "Copied" : ""}
      </span>
    </>
  );
}

/** A contact link with its copy button at the far end. */
function Contact({ children, copy, label }: { children: ReactNode; copy: string; label: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      {children}
      <CopyButton text={copy} label={label} />
    </div>
  );
}

export function BookingCard({ appointment: a, timezone }: { appointment: MyAppointment; timezone: string }) {
  const { label, chip } = STATUS[a.status];
  const at = (iso: string, opts: Intl.DateTimeFormatOptions) => fmtInstant(iso, timezone, opts);

  return (
    <Sheet
      title={a.client_name}
      footer={(close) => (
        <button
          type="button"
          onClick={close}
          className={`${SHEET_BUTTON} col-span-2 bg-primary text-on-primary hover:bg-primary-hover active:bg-primary-active`}
        >
          Done
        </button>
      )}
    >
      <span className={`inline-block rounded-sm px-2 py-1 text-eyebrow ${chip}`}>{label}</span>
      <dl className="mt-4 divide-y divide-hairline">
        <Field label="Phone">
          <Contact copy={displayPhone(a.client_phone)} label="Copy phone number">
            <a href={`tel:${a.client_phone}`} className={CONTACT_LINK}>
              <IconPhone className="size-4 shrink-0" />
              {displayPhone(a.client_phone)}
            </a>
          </Contact>
        </Field>
        <Field label="Email">
          {a.client_email ? (
            <Contact copy={a.client_email} label="Copy email">
              <a href={`mailto:${a.client_email}`} className={`${CONTACT_LINK} min-w-0 break-all`}>
                <IconMail className="size-4 shrink-0" />
                {a.client_email}
              </a>
            </Contact>
          ) : (
            notProvided
          )}
        </Field>
        <Field label="Notes">{a.client_notes || notProvided}</Field>
        <Field label="When">
          {at(a.starts_at, LONG_DAY)}
          <br />
          <span className="tabular-nums">{`${at(a.starts_at, TIME)} – ${at(a.ends_at, TIME)}`}</span>
        </Field>
        <Field label="Service">{a.service_title}</Field>
        <Field label="Length">{a.duration_min} min</Field>
        <Field label="Cleanup after">{a.buffer_after_min ? `${a.buffer_after_min} min` : "None"}</Field>
        <Field label="Price">{money.format(a.price_cents / 100)}</Field>
        <Field label="Submitted">{at(a.created_at, STAMP)}</Field>
        {a.status === "PENDING" && a.hold_expires_at && (
          <Field label="Request expires">{at(a.hold_expires_at, STAMP)}</Field>
        )}
      </dl>
    </Sheet>
  );
}
