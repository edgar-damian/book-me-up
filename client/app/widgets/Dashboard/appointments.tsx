import { useState, type ReactNode } from "react";
import { Link, useFetcher } from "react-router";
import {
  LAST_WEEK,
  type AppointmentStatus,
  type MyAppointment,
  type MyBookingRequests,
  type MyDay,
  type MyWeek,
} from "~/models/dashboard";
import { LONG_DAY, TIME, fmtDay, fmtInstant } from "~/widgets/BookingFlow/shared";
import { IconChevronRight, Spinner } from "~/widgets/kit";
import { view } from "~/widgets/Dashboard/view";

/* Seven of the worker's days at one shop, a card per day, paged a week at a time.
   This week also lists the requests still waiting on them in any week. Every time is
   put on the shop's clock, so the server render and hydration agree wherever each runs. */

export const ANSWER_FORM = "answer-request";

export const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
/** A moment on the shop's clock, e.g. "Oct 30, 8:30 AM". Also the booking card's. */
export const STAMP: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" };
const SHORT_DAY: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric" };
const RANGE_DAY: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" };

type Answer = "ACCEPTED" | "REJECTED";

// Whole class strings, so Tailwind finds each one.
export const STATUS: Record<AppointmentStatus, { label: string; chip: string }> = {
  PENDING: { label: "Pending", chip: "bg-status-pending-tint text-status-pending" },
  ACCEPTED: { label: "Accepted", chip: "bg-status-accepted-tint text-status-accepted" },
  REJECTED: { label: "Rejected", chip: "bg-status-rejected-tint text-status-rejected" },
  CANCELLED: { label: "Cancelled", chip: "bg-status-cancelled-tint text-status-cancelled" },
  COMPLETED: { label: "Completed", chip: "bg-status-completed-tint text-status-completed" },
  NO_SHOW: { label: "No-show", chip: "bg-status-no-show-tint text-status-no-show" },
};

// Column widths from md up, shared by the label row and each booking so they line up.
const TIME_COL = "md:w-28 md:shrink-0";
const WHO_COL = "md:min-w-0 md:flex-1 md:pr-4";
const PRICE_COL = "md:w-24 md:shrink-0";
const STATUS_COL = "md:w-28 md:shrink-0";
const ACTIONS_COL = "md:w-60 md:shrink-0";

const BUTTON =
  "inline-flex min-h-11 items-center justify-center rounded-md px-4 text-button " +
  "transition-colors duration-120 ease-standard disabled:pointer-events-none disabled:opacity-50";
// Also the inbox's, for a join request's answer.
export const ACCEPT = `${BUTTON} bg-primary text-on-primary hover:bg-primary-hover active:bg-primary-active`;
export const REJECT = `${BUTTON} border border-border-input bg-surface text-ink hover:bg-hover-wash active:bg-press-wash`;
export const CONFIRM = `${BUTTON} bg-danger text-on-danger hover:bg-danger-hover active:bg-danger-active`;

/** A button's text, kept in place but hidden while a spinner stands in, so the button keeps its width. */
export function Label({ text, sending, status }: { text: string; sending: boolean; status: string }) {
  return (
    <>
      <span className={sending ? "invisible" : undefined}>{text}</span>
      {sending && <Spinner label={status} className="absolute size-4" />}
    </>
  );
}

/**
 * One booking: a two-column block on a phone, one line of the table from md up. The
 * client's name links to the booking's card and stretches over the whole row; the
 * answer buttons sit above it. withDay adds the day and when a request expires, for
 * a list that spans many days.
 */
function Booking({
  appointment: a,
  timezone,
  chairId,
  page = 0,
  withDay = false,
  onAnswer,
}: {
  appointment: MyAppointment;
  timezone: string;
  chairId: string;
  /** The week showing, kept by the link to the card. */
  page?: number;
  withDay?: boolean;
  /** Called as an answer is sent. */
  onAnswer?: () => void;
}) {
  const time = fmtInstant(a.starts_at, timezone, TIME);
  const day = withDay ? fmtInstant(a.starts_at, timezone, SHORT_DAY) : null;
  // The day keeps each name apart from the day card's copy of the same request.
  const when = day ? `on ${day} at ${time}` : `at ${time}`;
  // Held by the row, not its buttons, so a refusal still shows once the row reloads with another status.
  const answer = useFetcher<{ error: string | null }>();
  const sending = answer.state === "idle" ? null : answer.formData?.get("status");
  // "kept" is the first pair again, with focus back on Reject.
  const [step, setStep] = useState<"answer" | "confirm" | "kept">("answer");
  // A settled fetcher no longer holds what it sent, so the row keeps it. A row the
  // reload no longer lists still shows its answer this way.
  const [sent, setSent] = useState<Answer | null>(null);
  const answered = answer.state === "idle" && answer.data?.error === null ? sent : null;
  const status = answered ?? a.status;
  const { label, chip } = STATUS[status];

  return (
    <li
      className={
        "relative grid grid-cols-2 gap-x-4 gap-y-3 px-4 py-4 transition-colors duration-120 ease-standard " +
        "hover:bg-hover-wash md:flex md:flex-wrap md:items-center md:gap-0 md:px-6 md:py-3"
      }
    >
      <div className={`col-start-1 row-start-1 ${TIME_COL}`}>
        {day && <p className="text-body-sm font-medium text-ink">{day}</p>}
        <p className={`text-body-sm tabular-nums ${day ? "text-ink-secondary" : "font-medium text-ink"}`}>{time}</p>
        <p className="text-caption text-ink-muted">{a.duration_min} min</p>
      </div>
      <div className={`col-start-1 row-start-2 min-w-0 break-words ${WHO_COL}`}>
        <p className="text-body-sm font-medium text-ink">
          <Link
            to={`?booking=${a.id}&${view(chairId, page)}`}
            preventScrollReset
            aria-label={`View ${a.client_name} ${when}`}
            className="after:absolute after:inset-0"
          >
            {a.client_name}
          </Link>
        </p>
        <p className="text-caption text-ink-muted">{a.service_title}</p>
      </div>
      <p className={`col-start-2 row-start-2 justify-self-end text-body-sm font-medium text-ink tabular-nums ${PRICE_COL}`}>
        {money.format(a.price_cents / 100)}
      </p>
      <div className={`col-start-2 row-start-1 justify-self-end text-right md:text-left ${STATUS_COL}`}>
        <span className={`inline-block rounded-sm px-2 py-1 text-eyebrow ${chip}`}>{label}</span>
        {withDay && status === "PENDING" && a.hold_expires_at && (
          <p className="mt-1 text-caption text-ink-muted">{`Expires ${fmtInstant(a.hold_expires_at, timezone, STAMP)}`}</p>
        )}
      </div>
      {status === "PENDING" ? (
        <answer.Form
          method="post"
          onSubmit={onAnswer}
          className={`relative col-span-2 grid grid-cols-2 gap-2 md:flex md:justify-end ${ACTIONS_COL}`}
        >
          <input type="hidden" name="intent" value={ANSWER_FORM} />
          <input type="hidden" name="appointment" value={a.id} />
          {/* Keyed, so each pair mounts fresh and autoFocus lands; nothing is focused on the first render. */}
          {step === "confirm" ? (
            <>
              <button
                key="keep"
                type="button"
                autoFocus
                disabled={!!sending}
                onClick={() => setStep("kept")}
                aria-label={`Keep request from ${a.client_name} ${when}`}
                className={REJECT}
              >
                Keep
              </button>
              <button
                key="reject-request"
                type="submit"
                name="status"
                value="REJECTED"
                onClick={() => setSent("REJECTED")}
                aria-busy={sending === "REJECTED" || undefined}
                aria-label={`Reject request from ${a.client_name} ${when}`}
                className={`relative ${CONFIRM} ${sending ? "pointer-events-none" : ""}`}
              >
                <Label text="Reject request" sending={sending === "REJECTED"} status="Rejecting…" />
              </button>
            </>
          ) : (
            <>
              <button
                key="accept"
                type="submit"
                name="status"
                value="ACCEPTED"
                onClick={() => setSent("ACCEPTED")}
                aria-busy={sending === "ACCEPTED" || undefined}
                aria-label={`Accept ${a.client_name} ${when}`}
                className={`relative ${ACCEPT} ${sending ? "pointer-events-none" : ""}`}
              >
                <Label text="Accept" sending={sending === "ACCEPTED"} status="Accepting…" />
              </button>
              <button
                key="reject"
                type="button"
                autoFocus={step === "kept"}
                disabled={!!sending}
                onClick={() => setStep("confirm")}
                aria-label={`Reject ${a.client_name} ${when}`}
                className={REJECT}
              >
                Reject
              </button>
            </>
          )}
        </answer.Form>
      ) : (
        <div className={`hidden md:block ${ACTIONS_COL}`} />
      )}
      {answer.data?.error && (
        <p role="alert" className="col-span-2 text-body-sm text-danger-text md:basis-full md:pt-2 md:text-right">
          {answer.data.error}
        </p>
      )}
    </li>
  );
}

/** The column names over a card's rows, from md up. Each row names its own parts for screen readers. */
function ColumnLabels({ time }: { time: string }) {
  return (
    <div
      aria-hidden="true"
      className="hidden border-t border-hairline bg-surface-sunken px-6 py-2 text-eyebrow text-ink-muted md:flex"
    >
      <span className={TIME_COL}>{time}</span>
      <span className={WHO_COL}>Client and service</span>
      <span className={PRICE_COL}>Price</span>
      <span className={STATUS_COL}>Status</span>
      <span className={ACTIONS_COL} />
    </div>
  );
}

/**
 * The bookings at the chair still waiting on the worker, soonest first, whatever
 * week they fall in. Like the inbox, a row answered here stays to show what became
 * of it; one answered anywhere else leaves on the next reload.
 */
function BookingRequests({ requests, chairId }: { requests: MyBookingRequests; chairId: string }) {
  // Every request seen since the list mounted, and the ones answered from it.
  const [seen, setSeen] = useState(requests.requests);
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set());
  const added = requests.requests.filter((r) => !seen.some((s) => s.id === r.id));
  if (added.length) {
    setSeen([...seen, ...added].sort((x, y) => Date.parse(x.starts_at) - Date.parse(y.starts_at)));
  }

  // The latest copy of each, else the last one seen, for a request answered here.
  const fresh = new Map(requests.requests.map((r) => [r.id, r]));
  const shown = seen.flatMap((s) => fresh.get(s.id) ?? (kept.has(s.id) ? s : []));
  if (!shown.length) return null;
  const waiting = requests.requests.length;

  return (
    <section className="overflow-hidden rounded-lg border border-hairline bg-surface">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-4 md:px-6">
        <h2 className="text-title text-ink">Requests</h2>
        <p className="text-caption text-ink-muted">
          {waiting ? `${waiting} ${waiting === 1 ? "needs" : "need"} your response` : "All answered"}
        </p>
      </header>
      <ColumnLabels time="When" />
      <ol className="divide-y divide-hairline border-t border-hairline">
        {shown.map((r) => (
          <Booking
            key={r.id}
            appointment={r}
            timezone={requests.timezone}
            chairId={chairId}
            withDay
            onAnswer={() => setKept((k) => new Set(k).add(r.id))}
          />
        ))}
      </ol>
    </section>
  );
}

/** One day's card. index counts days from today, so only today and tomorrow are named that. */
function DayCard({
  day,
  index,
  page,
  timezone,
  chairId,
}: {
  day: MyDay;
  index: number;
  page: number;
  timezone: string;
  chairId: string;
}) {
  const title = index === 0 ? "Today" : index === 1 ? "Tomorrow" : fmtDay(day.day, { weekday: "long" });
  const date = fmtDay(day.day, index < 2 ? LONG_DAY : { month: "long", day: "numeric" });
  const count = day.appointments.length;
  const empty = day.day_off ? "Day off" : index === 0 ? "No appointments today yet" : "No appointments yet";

  return (
    <section className="overflow-hidden rounded-lg border border-hairline bg-surface">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-4 md:px-6">
        <h2 className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-title text-ink">{title}</span>{" "}
          <span className="text-body-sm text-ink-muted">{date}</span>
        </h2>
        {count > 0 && (
          <p className="text-caption text-ink-muted">
            {count} {count === 1 ? "appointment" : "appointments"}
          </p>
        )}
      </header>
      {count > 0 ? (
        <>
          <ColumnLabels time="Time" />
          <ol className="divide-y divide-hairline border-t border-hairline">
            {day.appointments.map((a) => (
              <Booking key={a.id} appointment={a} timezone={timezone} chairId={chairId} page={page} />
            ))}
          </ol>
        </>
      ) : (
        <p className="border-t border-hairline px-4 py-4 text-body-sm text-ink-muted md:px-6">{empty}</p>
      )}
    </section>
  );
}

const PAGE_LINK = "grid size-11 shrink-0 place-items-center rounded-md transition-colors duration-120 ease-standard";

/** A ghost icon link to another week, or the same icon faded when there is none that way. */
function PageLink({ to, label, children }: { to: string | null; label: string; children: ReactNode }) {
  if (to === null) {
    return (
      <span role="link" aria-disabled="true" aria-label={label} className={`${PAGE_LINK} text-ink-faint`}>
        {children}
      </span>
    );
  }
  return (
    <Link
      to={to}
      preventScrollReset
      aria-label={label}
      className={`${PAGE_LINK} text-ink hover:bg-hover-wash active:bg-press-wash`}
    >
      {children}
    </Link>
  );
}

/** Which week is showing, with links a week back and a week on. Weeks run forward from this one only. */
function WeekPager({ week, page, chairId }: { week: MyWeek; page: number; chairId: string }) {
  const first = week.days.at(0)?.day;
  const last = week.days.at(-1)?.day;
  const name = page === 0 ? "This week" : page === 1 ? "Next week" : `In ${page} weeks`;

  return (
    <nav aria-label="Weeks" className="flex items-center justify-between gap-2">
      <PageLink to={page > 0 ? `?${view(chairId, page - 1)}` : null} label="Previous week">
        <IconChevronRight className="size-5 rotate-180" />
      </PageLink>
      <p aria-live="polite" className="text-center">
        <span className="block text-title text-ink">{name}</span>
        {first && last && (
          <span className="block text-body-sm text-ink-muted">
            {fmtDay(first, RANGE_DAY)} – {fmtDay(last, RANGE_DAY)}
          </span>
        )}
      </p>
      <PageLink to={page < LAST_WEEK ? `?${view(chairId, page + 1)}` : null} label="Next week">
        <IconChevronRight className="size-5" />
      </PageLink>
    </nav>
  );
}

/**
 * On this week, the requests still waiting on the worker in any week. Then which
 * week is showing and a card per day of it at the chair. A request this week shows
 * in both.
 */
export function UpcomingWeek({
  week,
  page,
  requests,
  chairId,
}: {
  week: MyWeek;
  /** How many weeks after this one the week showing is. */
  page: number;
  /** Null on any week but this one. */
  requests: MyBookingRequests | null;
  chairId: string;
}) {
  return (
    <div className="mt-6 grid gap-4 md:gap-6">
      {/* Keyed by chair, so a row kept after its answer doesn't follow to another shop. */}
      {requests && <BookingRequests key={chairId} requests={requests} chairId={chairId} />}
      <WeekPager week={week} page={page} chairId={chairId} />
      {week.days.map((d, i) => (
        <DayCard
          key={d.day}
          day={d}
          index={page * 7 + i}
          page={page}
          timezone={week.timezone}
          chairId={chairId}
        />
      ))}
    </div>
  );
}
