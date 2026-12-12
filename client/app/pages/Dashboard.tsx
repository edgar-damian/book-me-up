import { useEffect, useState } from "react";
import { Link, useNavigation } from "react-router";
import { Container, IconInbox } from "~/widgets/kit";
import { SiteHeader } from "~/widgets/siteHeader";
import { CompanyFooter } from "~/widgets/companyFooter";
import { EditDialog, type Editing } from "~/widgets/Dashboard/editDialog";
import { BookingCard, CopyButton } from "~/widgets/Dashboard/bookingCard";
import { Inbox } from "~/widgets/Dashboard/inbox";
import { ShopSwitcher } from "~/widgets/Dashboard/shopSwitcher";
import { UpcomingWeek } from "~/widgets/Dashboard/appointments";
import { view } from "~/widgets/Dashboard/view";
import type { JoinRequest, MyBookingRequests, MyChair, MyWeek, TimeOffConflict } from "~/models/dashboard";

type Props = {
  /** Every shop the worker works at, or has asked to join. */
  chairs: MyChair[];
  /** The shop whose week is showing, or null until a shop accepts the worker. */
  chair: MyChair | null;
  week: MyWeek | null;
  /** How many weeks after this one the week showing is, from ?week=. */
  page: number;
  /** The bookings at the shop showing still waiting on an answer, in any week. Null after week 0. */
  bookingRequests: MyBookingRequests | null;
  /** Workers waiting to join the shops the worker owns. */
  requests: JoinRequest[];
  /** The worker's page slug, or null until the page is public. */
  workerSlug?: string | null;
  /** The part of the setup the header's links open, from ?edit=. */
  editing: Editing | null;
  /** True while the inbox is open, from ?inbox. */
  inbox: boolean;
  /** The booking whose card is open, from ?booking=. */
  booking: string | null;
  /** Why the last save was refused. */
  error: string | null;
  /** The bookings that time off just saved falls on. */
  conflicts: TimeOffConflict[] | null;
};

/** One public link and its copy button. The origin is read in the browser, after hydration. */
function ShareLink({ label, path }: { label: string; path: string }) {
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);

  return (
    <div className="flex items-center gap-2 px-4 md:px-6">
      <dt className="w-20 shrink-0 text-ink-muted">{label}:</dt>
      <dd className="min-w-0 flex-1 truncate text-ink">
        {origin}
        {path}
      </dd>
      <CopyButton text={origin + path} label={`Copy ${label.toLowerCase()}`} />
    </div>
  );
}

export function Dashboard({
  chairs,
  chair,
  week,
  page,
  bookingRequests,
  requests,
  workerSlug,
  editing,
  inbox,
  booking,
  error,
  conflicts,
}: Props) {
  // formMethod stays "POST" through the redirect that closes the dialog.
  const busy = useNavigation().formMethod === "POST";
  const shops = chairs.filter((c) => c.is_active);
  const waiting = chairs.find((c) => !c.is_active && !c.declined_at);
  const unanswered = requests.length;
  // A booking no longer listed, such as one cancelled since, opens nothing.
  const listed = [...(bookingRequests?.requests ?? []), ...(week?.days.flatMap((d) => d.appointments) ?? [])];
  const opened = booking ? listed.find((a) => a.id === booking) : undefined;

  return (
    <div className="overflow-x-clip bg-canvas-soft text-ink">
      <SiteHeader shop />
      <main>
        <section className="py-8 md:py-12">
          <Container>
            <div className="max-w-4xl">
              {chair && shops.length > 1 && (
                <ShopSwitcher chairs={shops} chair={chair} to={(c) => `?chair=${c.id}`} className="mb-6" />
              )}
              {chair && (
                <dl className="mb-6 divide-y divide-hairline rounded-lg border border-hairline bg-surface text-body-sm">
                  <ShareLink label="Shop link" path={`/shops/${chair.shop.slug}`} />
                  {workerSlug && <ShareLink label="Your link" path={`/view-services/${workerSlug}`} />}
                </dl>
              )}
              <div className="flex items-center justify-between gap-4">
                <h1 className="text-heading-2 text-ink">Upcoming appointments</h1>
                {/* Keeps the shop and week that are showing, so closing the inbox lands back on them. */}
                <Link
                  to={chair ? `?inbox&${view(chair.id, page)}` : "?inbox"}
                  preventScrollReset
                  aria-label={unanswered ? `Inbox, ${unanswered} ${unanswered === 1 ? "request" : "requests"}` : "Inbox"}
                  className="relative inline-flex size-11 shrink-0 items-center justify-center rounded-md border border-border-input bg-surface text-ink transition-colors duration-120 ease-standard hover:bg-hover-wash active:bg-press-wash"
                >
                  <IconInbox className="size-5" />
                  {unanswered > 0 && (
                    <span
                      aria-hidden="true"
                      className="absolute -top-1.5 -right-1.5 grid h-5 min-w-5 place-items-center rounded-pill bg-badge px-1 text-eyebrow text-on-badge ring-2 ring-canvas-soft"
                    >
                      {unanswered > 9 ? "9+" : unanswered}
                    </span>
                  )}
                </Link>
              </div>
              {week && chair ? (
                <UpcomingWeek week={week} page={page} requests={bookingRequests} chairId={chair.id} />
              ) : (
                <p className="mt-1 text-body-sm text-ink-secondary">
                  We're waiting for {waiting?.shop.name ?? "your shop"} to approve you.
                </p>
              )}
            </div>
          </Container>
        </section>
      </main>
      <CompanyFooter />
      {editing && <EditDialog editing={editing} error={error} conflicts={conflicts} busy={busy} />}
      {inbox && <Inbox requests={requests} />}
      {opened && week && <BookingCard appointment={opened} timezone={week.timezone} />}
    </div>
  );
}
