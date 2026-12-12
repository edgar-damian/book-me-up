import { data, redirect } from "react-router";
import type { Route } from "./+types/dashboard";
import { Dashboard } from "../pages/Dashboard";
import type { Me } from "~/models/auth";
import type { JoinRequest, MyBookingRequests, MyChair, MyTimeOff, MyWeek, MyWorkerProfile } from "~/models/dashboard";
import { authorize, toLogin } from "~/auth.server";
import {
  answerJoinRequest,
  answerRequest,
  apiGet,
  loadSetup,
  saveProfile,
  saveSchedule,
  saveServices,
  saveTimeOff,
} from "~/dashboard.server";
import { ANSWER_FORM } from "~/widgets/Dashboard/appointments";
import { STEPS } from "~/widgets/Dashboard/onboarding";
import type { Editing } from "~/widgets/Dashboard/editDialog";
import { JOIN_ANSWER_FORM } from "~/widgets/Dashboard/inbox";
import { PROFILE_FORM } from "~/widgets/Dashboard/workerProfile";
import { HOURS_FORM } from "~/widgets/Dashboard/schedule";
import { SERVICES_FORM } from "~/widgets/Dashboard/services";
import { TIME_OFF_FORM } from "~/widgets/Dashboard/timeOff";
import { keepView, pageOf } from "~/widgets/Dashboard/view";

export function meta({}: Route.MetaArgs) {
  return [{ title: "Dashboard" }];
}

/**
 * The part of the setup ?edit= opens, or null when it names none or that part
 * has nothing to edit. Hours and time off open at the shop ?chair= names, else
 * the one the worker has joined, else their waiting request. Time off blocks
 * every shop; that one only puts its days on a calendar.
 */
async function editingFor(
  request: Request,
  token: string,
  edit: string | null,
  chairId: string | null,
  { profile, chairs, services }: Awaited<ReturnType<typeof loadSetup>>,
): Promise<Editing | null> {
  if (edit === "profile") return profile ? { edit, profile } : null;
  if (edit === "services") return { edit, services: services ?? [] };
  if ((edit !== "schedule" && edit !== "time-off") || !chairs) return null;
  const chair = chairs.find((c) => c.id === chairId) ?? chairs.find((c) => c.is_active) ?? chairs[0];
  if (!chair) return null;
  if (edit === "schedule") return { edit, chairs, chair };
  const timeOff = await apiGet<MyTimeOff>(request, token, `/dashboard/time-off?chair=${encodeURIComponent(chair.id)}`);
  return timeOff ? { edit, chair, timeOff } : null;
}

// authorize has already renewed a token that was about to expire, so a 401 here
// means the session itself is gone.
export async function loader({ request }: Route.LoaderArgs) {
  const { token, setCookie } = await authorize(request);

  const res = await fetch(`${process.env.API_URL}/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401) throw await toLogin(request);
  if (!res.ok) throw new Response("Service temporarily unavailable", { status: 503 });

  const me: Me = await res.json();
  const headers = setCookie ? { "Set-Cookie": setCookie } : undefined;
  const params = new URL(request.url).searchParams;
  const edit = params.get("edit");
  const setup = !me.is_live || edit ? await loadSetup(request, token) : null;
  // A worker with steps left goes back to them, and one their shop declined goes
  // to the last step to choose another. One waiting on their shop has nothing
  // left to do there, so they get the dashboard too.
  if (!me.is_live && setup && (setup.reached < STEPS.length - 1 || setup.chair?.declined_at)) {
    throw redirect("/onboarding", { headers });
  }
  const editing = setup && (await editingFor(request, token, edit, params.get("chair"), setup));

  // The week is at the shop ?chair= names, else the first one the worker has joined.
  const chairs = setup ? (setup.chairs ?? []) : ((await apiGet<MyChair[]>(request, token, "/dashboard/chairs")) ?? []);
  const shops = chairs.filter((c) => c.is_active);
  const chair = shops.find((c) => c.id === params.get("chair")) ?? shops.at(0) ?? null;
  // ?week= pages forward from this week. One the API would refuse shows this week.
  const page = pageOf(params);
  // The requests to join the shops the worker owns put a count on the inbox.
  // A worker who owns no shop always gets none. Booking requests have no end date,
  // so one booked past the week still shows before its hold runs out. They are
  // listed on this week only.
  const [week, bookingRequests, requests, profile] = await Promise.all([
    chair
      ? apiGet<MyWeek>(
          request,
          token,
          `/dashboard/chairs/${encodeURIComponent(chair.id)}/appointments${page ? `?week=${page}` : ""}`,
        )
      : null,
    chair && page === 0
      ? apiGet<MyBookingRequests>(
          request,
          token,
          `/dashboard/chairs/${encodeURIComponent(chair.id)}/booking-requests`,
        )
      : null,
    apiGet<JoinRequest[]>(request, token, "/dashboard/join-requests"),
    setup ? setup.profile : apiGet<MyWorkerProfile>(request, token, "/dashboard/profile"),
  ]);
  return data(
    {
      editing,
      inbox: params.has("inbox"),
      booking: params.get("booking"),
      chairs,
      chair,
      week,
      page,
      bookingRequests,
      requests: requests ?? [],
      // The worker's page link, once the page is public.
      workerSlug: profile?.is_active ? profile.slug : null,
    },
    headers ? { headers } : undefined,
  );
}

/** What saves each form the edit dialog holds, named by its intent. */
function saverFor(intent: FormDataEntryValue | null) {
  switch (intent) {
    case PROFILE_FORM:
      return saveProfile;
    case HOURS_FORM:
      return saveSchedule;
    case SERVICES_FORM:
      return saveServices;
    default:
      return null;
  }
}

// Every response passes setCookie on: authorize may have renewed the session,
// and the refresh token in the old cookie is already spent. Every answer with data
// carries both keys, or TypeScript folds the one with conflicts into the rest.
export async function action({ request }: Route.ActionArgs) {
  const { token, setCookie } = await authorize(request);
  const headers = setCookie ? { "Set-Cookie": setCookie } : undefined;

  const fd = await request.formData();
  // An answer posts from its row and leaves the page where it is. A refusal goes back
  // without an error status, so the week still reloads and shows what became of the booking.
  if (fd.get("intent") === ANSWER_FORM) {
    const refused = await answerRequest(request, token, fd);
    return data({ error: refused?.error ?? null, conflicts: null }, { headers });
  }
  // A join request is answered the same way, so the badge drops on the reload
  // while the inbox keeps the row.
  if (fd.get("intent") === JOIN_ANSWER_FORM) {
    const refused = await answerJoinRequest(request, token, fd);
    return data({ error: refused?.error ?? null, conflicts: null }, { headers });
  }

  // A refusal leaves the dialog open, since the form posted to its own ?edit= URL.
  // That URL also holds the shop and week the dashboard was showing, which the redirect keeps.
  const kept = keepView(new URL(request.url).searchParams);
  const back = kept ? `/dashboard?${kept}` : "/dashboard";

  // Time off is saved even over bookings. When it falls on some, the dialog stays
  // open to list them, and the loaders still reload behind it.
  if (fd.get("intent") === TIME_OFF_FORM) {
    const saved = await saveTimeOff(request, token, fd);
    if ("error" in saved) {
      return data({ error: saved.error, conflicts: null }, { status: saved.status, headers });
    }
    if (saved.conflicts.length) return data({ error: null, conflicts: saved.conflicts }, { headers });
    return redirect(back, { headers });
  }

  const save = saverFor(fd.get("intent"));
  if (!save) throw new Response("Unknown form", { status: 400 });

  const refused = await save(request, token, fd);
  if (refused) return data({ error: refused.error, conflicts: null }, { status: refused.status, headers });
  return redirect(back, { headers });
}

export default function DashboardRoute({ loaderData, actionData }: Route.ComponentProps) {
  return (
    <Dashboard
      chairs={loaderData.chairs}
      chair={loaderData.chair}
      week={loaderData.week}
      page={loaderData.page}
      bookingRequests={loaderData.bookingRequests}
      requests={loaderData.requests}
      workerSlug={loaderData.workerSlug}
      editing={loaderData.editing}
      inbox={loaderData.inbox}
      booking={loaderData.booking}
      error={actionData?.error ?? null}
      conflicts={actionData?.conflicts ?? null}
    />
  );
}
