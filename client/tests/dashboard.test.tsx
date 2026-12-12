import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRoutesStub, data, redirect } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Me } from "~/models/auth";
import type {
  AppointmentStatus,
  JoinRequest,
  MyAppointment,
  MyBookingRequests,
  MyChair,
  MyDay,
  MyService,
  MyStretch,
  MyTimeOff,
  MyWeek,
  MyWorkerProfile,
  TimeOffConflict,
} from "~/models/dashboard";
import { LAST_WEEK } from "~/models/dashboard";
import DashboardRoute, { action, loader } from "~/routes/dashboard";
import { commitSession, getSession } from "~/sessions.server";
import type { Editing } from "~/widgets/Dashboard/editDialog";
import { pageOf } from "~/widgets/Dashboard/view";
import { expectHeadingOutline } from "./helpers";

const API_URL = "http://api.test";
const NOW = 1_800_000_000; // unix seconds
const ME: Me = {
  first_name: "Ada",
  last_name: "Lovelace",
  email: "ada@example.com",
  has_worker_profile: true,
  has_shop: true,
  is_live: true,
};
const RENEWED = { access_token: "access-2", refresh_token: "refresh-2", expires_at: NOW + 3600 };
const PROFILE: MyWorkerProfile = {
  slug: "ada-cuts",
  first_name: "Ada",
  last_name: "Lovelace",
  bio: "Fades and beard work.",
  public_email: "ada@example.com",
  public_phone: "+15125550100",
  is_active: true,
  auto_accept: false,
};
/** Monday, 9:00 to 17:00. */
const MONDAY = { day_of_week: 1, start_minute: 540, end_minute: 1020, break_start_minute: null, break_end_minute: null };
const JOINED: MyChair = {
  id: "0000000c-0000-4000-8000-000000000002",
  shop: { slug: "regular-cutz", name: "Regular Cutz" },
  is_active: true,
  declined_at: null,
  schedule_days: [MONDAY],
};
const WAITING: MyChair = {
  id: "0000000c-0000-4000-8000-000000000001",
  shop: { slug: "krusty-fadez", name: "Krusty Fadez" },
  is_active: false,
  declined_at: null,
  schedule_days: [],
};
/** A second shop the worker has joined. */
const FADE_LAB: MyChair = {
  id: "0000000c-0000-4000-8000-000000000003",
  shop: { slug: "fade-lab", name: "Fade Lab" },
  is_active: true,
  declined_at: null,
  schedule_days: [MONDAY],
};

/** A booking at Regular Cutz, which keeps Los Angeles time. */
const booking = (id: number, fields: Omit<MyAppointment, "id">): MyAppointment => ({
  id: `00000007-0000-4000-8000-00000000000${id}`,
  ...fields,
});
const DANIEL = booking(1, {
  starts_at: "2026-10-30T16:00:00Z", // 9:00 AM in Los Angeles
  ends_at: "2026-10-30T16:45:00Z",
  duration_min: 45,
  buffer_after_min: 10,
  client_name: "Daniel Kim",
  client_phone: "+13105550101",
  client_email: "daniel@example.com",
  client_notes: `"skin fade" or "low taper", keep the length on top`,
  service_title: "Skin fade",
  price_cents: 3500,
  status: "ACCEPTED",
  hold_expires_at: null,
  created_at: "2026-10-28T22:15:00Z", // 3:15 PM
});
/** Booked without an email or notes. */
const CHRIS = booking(2, {
  starts_at: "2026-10-30T17:00:00Z", // 10:00 AM
  ends_at: "2026-10-30T18:00:00Z",
  duration_min: 60,
  buffer_after_min: 0,
  client_name: "Chris Alvarez",
  client_phone: "+447700900123",
  client_email: null,
  client_notes: null,
  service_title: "Haircut + beard trim",
  price_cents: 5000,
  status: "PENDING",
  hold_expires_at: "2026-10-30T15:30:00Z", // 8:30 AM
  created_at: "2026-10-29T15:30:00Z",
});
const SAM = booking(3, {
  starts_at: "2026-10-30T20:00:00Z", // 1:00 PM
  ends_at: "2026-10-30T20:45:00Z",
  duration_min: 45,
  buffer_after_min: 10,
  client_name: "Sam Whitaker",
  client_phone: "+13105550103",
  client_email: null,
  client_notes: null,
  service_title: "Hot towel shave",
  price_cents: 4500,
  status: "REJECTED",
  hold_expires_at: null,
  created_at: "2026-10-27T18:00:00Z",
});
const ETHAN = booking(4, {
  starts_at: "2026-11-02T17:30:00Z", // 9:30 AM, after the clocks go back
  ends_at: "2026-11-02T17:50:00Z",
  duration_min: 20,
  buffer_after_min: 5,
  client_name: "Ethan Brooks",
  client_phone: "+13105550104",
  client_email: "ethan@example.com",
  client_notes: null,
  service_title: "Buzz cut",
  price_cents: 2500,
  status: "PENDING",
  hold_expires_at: "2026-11-01T18:00:00Z",
  created_at: "2026-10-31T18:00:00Z",
});
/** A request three weeks out, past the seven days the week shows. */
const LATER = booking(5, {
  starts_at: "2026-11-20T18:00:00Z", // 10:00 AM on Friday, November 20
  ends_at: "2026-11-20T18:45:00Z",
  duration_min: 45,
  buffer_after_min: 10,
  client_name: "Maya Patel",
  client_phone: "+13105550105",
  client_email: null,
  client_notes: null,
  service_title: "Skin fade",
  price_cents: 3500,
  status: "PENDING",
  hold_expires_at: "2026-10-31T19:00:00Z", // 12:00 PM
  created_at: "2026-10-30T19:00:00Z",
});
/** Every request waiting at the shop, soonest first: two this week and one past it. */
const REQUESTS: MyBookingRequests = { timezone: "America/Los_Angeles", requests: [CHRIS, ETHAN, LATER] };
const day = (date: string, appointments: MyAppointment[] = [], day_off = false): MyDay => ({
  day: date,
  day_off,
  appointments,
});
/** Friday, October 30 to Thursday, November 5, closed on Sundays and Thursdays. */
const WEEK: MyWeek = {
  timezone: "America/Los_Angeles",
  days: [
    day("2026-10-30", [DANIEL, CHRIS, SAM]),
    day("2026-10-31"),
    day("2026-11-01", [], true),
    day("2026-11-02", [ETHAN]),
    day("2026-11-03"),
    day("2026-11-04"),
    day("2026-11-05", [], true),
  ],
};
const SKIN_FADE: MyService = {
  id: "0000000d-0000-4000-8000-000000000001",
  title: "Skin fade",
  description: "Includes lineup.",
  price_cents: 3500,
  duration_min: 45,
  buffer_after_min: 10,
};
const BEARD_TRIM: MyService = {
  id: "0000000d-0000-4000-8000-000000000002",
  title: "Beard trim",
  description: "",
  price_cents: 2000,
  duration_min: 20,
  buffer_after_min: 0,
};
/** Monday and Tuesday off, on Regular Cutz's calendar. */
const AWAY: MyStretch = {
  id: "00000009-0000-4000-8000-000000000001",
  first_day: "2026-11-02",
  last_day: "2026-11-03",
  bookings: 1,
};
/** Ethan's Monday request, which falls in AWAY. */
const ETHAN_AWAY: TimeOffConflict = {
  id: ETHAN.id,
  starts_at: ETHAN.starts_at,
  duration_min: ETHAN.duration_min,
  client_name: ETHAN.client_name,
  service_title: ETHAN.service_title,
  status: ETHAN.status,
  shop: { slug: "regular-cutz", name: "Regular Cutz", timezone: "America/Los_Angeles" },
};
const TIME_OFF: MyTimeOff = {
  timezone: "America/Los_Angeles",
  today: "2026-10-30",
  stretches: [AWAY],
  conflicts: [ETHAN_AWAY],
};
/** A worker asking to join Regular Cutz, which the signed-in worker owns. */
const SQUIDWARD: JoinRequest = {
  id: "0000000c-0000-4000-8000-000000000004",
  requested_at: "2026-10-29T18:00:00Z",
  shop: { slug: "regular-cutz", name: "Regular Cutz" },
  worker: {
    first_name: "Squidward",
    last_name: "Tentacles",
    bio: "Clarinet player, reluctant barber.",
    public_email: "squidward@example.com",
    public_phone: null,
  },
};
/** `n` requests to join, each under its own chair id. */
const asking = (n: number): JoinRequest[] =>
  Array.from({ length: n }, (_, i) => ({
    ...SQUIDWARD,
    id: `0000000c-0000-4000-8000-${String(100 + i).padStart(12, "0")}`,
  }));
/** The inbox of a worker nobody is asking to join. */
const NO_REQUESTS = { "/dashboard/join-requests": { status: 200, body: [] } };
/** No booking waiting on the worker at a shop. */
const NO_BOOKINGS: MyBookingRequests = { timezone: "America/Los_Angeles", requests: [] };
const nothingWaiting = (chairs: MyChair[]) =>
  Object.fromEntries(
    chairs.map((c) => [`/dashboard/chairs/${c.id}/booking-requests`, { status: 200, body: NO_BOOKINGS }]),
  );
/** No booking waiting at either shop the worker has joined. */
const NOTHING_WAITING = nothingWaiting([JOINED, FADE_LAB]);

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", "test-secret");
  vi.stubEnv("API_URL", API_URL);
  vi.spyOn(Date, "now").mockReturnValue(NOW * 1000);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** The cookie a logged-in visitor sends, holding a token that expires in `expiresIn` seconds. */
async function cookie(expiresIn: number) {
  const session = await getSession(null);
  session.set("access_token", "access-1");
  session.set("refresh_token", "refresh-1");
  session.set("expires_at", NOW + expiresIn);
  return (await commitSession(session)).split(";")[0];
}

/** fetch answering each API path with its status, and its body as JSON when given. */
function stubApi(answers: Record<string, { status: number; body?: unknown }>) {
  const fetchMock = vi.fn<typeof fetch>(async (input) => {
    const { status, body } = answers[String(input).replace(API_URL, "")];
    return new Response(body === undefined ? null : JSON.stringify(body), { status });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const load = (cookieHeader?: string, search = "") =>
  loader({
    request: new Request(`http://localhost/dashboard${search}`, {
      headers: cookieHeader ? { Cookie: cookieHeader } : {},
    }),
  } as Parameters<typeof loader>[0]);

/** What a loader threw, as the Response it should be. */
async function thrown(promise: Promise<unknown>) {
  const error = await promise.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(Response);
  return error as Response;
}

describe("dashboard loader", () => {
  it("sends a visitor without the cookie to /login", async () => {
    const response = await thrown(load());

    expect(response.headers.get("Location")).toBe("/login");
  });

  it("asks /auth/me with the token, and leaves a fresh cookie alone", async () => {
    const fetchMock = stubApi({
      "/auth/me": { status: 200, body: ME },
      "/dashboard/profile": { status: 200, body: PROFILE },
      "/dashboard/chairs": { status: 200, body: [] },
      ...NO_REQUESTS,
    });

    const result = await load(await cookie(3600));

    expect(result.init).toBeNull();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${API_URL}/auth/me`);
    expect(init?.headers).toEqual({ Authorization: "Bearer access-1" });
  });

  it("shows the week at the first shop the worker has joined, as the worker", async () => {
    const fetchMock = stubApi({
      "/auth/me": { status: 200, body: ME },
      "/dashboard/profile": { status: 200, body: PROFILE },
      "/dashboard/chairs": { status: 200, body: [WAITING, JOINED] },
      [`/dashboard/chairs/${JOINED.id}/appointments`]: { status: 200, body: WEEK },
      ...NOTHING_WAITING,
      ...NO_REQUESTS,
    });

    const result = await load(await cookie(3600));

    expect(result.data).toEqual({
      editing: null,
      inbox: false,
      booking: null,
      chairs: [WAITING, JOINED],
      chair: JOINED,
      week: WEEK,
      page: 0,
      bookingRequests: NO_BOOKINGS,
      requests: [],
      workerSlug: "ada-cuts",
    });
    expect(fetchMock).toHaveBeenCalledTimes(6);
    for (const [, init] of fetchMock.mock.calls) {
      expect(init?.headers).toEqual({ Authorization: "Bearer access-1" });
    }
  });

  it("shows the week at the shop ?chair= names", async () => {
    stubApi({
      "/auth/me": { status: 200, body: ME },
      "/dashboard/profile": { status: 200, body: PROFILE },
      "/dashboard/chairs": { status: 200, body: [JOINED, FADE_LAB] },
      [`/dashboard/chairs/${FADE_LAB.id}/appointments`]: { status: 200, body: WEEK },
      ...NOTHING_WAITING,
      ...NO_REQUESTS,
    });

    const result = await load(await cookie(3600), `?chair=${FADE_LAB.id}`);

    expect(result.data).toMatchObject({ chair: FADE_LAB, week: WEEK });
  });

  it("shows the first shop when ?chair= names a request still waiting", async () => {
    stubApi({
      "/auth/me": { status: 200, body: ME },
      "/dashboard/profile": { status: 200, body: PROFILE },
      "/dashboard/chairs": { status: 200, body: [WAITING, JOINED] },
      [`/dashboard/chairs/${JOINED.id}/appointments`]: { status: 200, body: WEEK },
      ...NOTHING_WAITING,
      ...NO_REQUESTS,
    });

    const result = await load(await cookie(3600), `?chair=${WAITING.id}`);

    expect(result.data).toMatchObject({ chair: JOINED, week: WEEK });
  });

  it("asks for the requests waiting at the shop ?chair= names, as the worker", async () => {
    const path = `/dashboard/chairs/${FADE_LAB.id}/booking-requests`;
    const fetchMock = stubApi({
      "/auth/me": { status: 200, body: ME },
      "/dashboard/profile": { status: 200, body: PROFILE },
      "/dashboard/chairs": { status: 200, body: [JOINED, FADE_LAB] },
      [`/dashboard/chairs/${FADE_LAB.id}/appointments`]: { status: 200, body: WEEK },
      [path]: { status: 200, body: REQUESTS },
      ...NO_REQUESTS,
    });

    const result = await load(await cookie(3600), `?chair=${FADE_LAB.id}`);

    expect(result.data.bookingRequests).toEqual(REQUESTS);
    const [, init] = fetchMock.mock.calls.find(([url]) => url === `${API_URL}${path}`)!;
    expect(init?.headers).toEqual({ Authorization: "Bearer access-1" });
  });

  it("logs the visitor out when the API rejects the token for the requests", async () => {
    stubApi({
      "/auth/me": { status: 200, body: ME },
      "/dashboard/profile": { status: 200, body: PROFILE },
      "/dashboard/chairs": { status: 200, body: [JOINED] },
      [`/dashboard/chairs/${JOINED.id}/appointments`]: { status: 200, body: WEEK },
      [`/dashboard/chairs/${JOINED.id}/booking-requests`]: { status: 401 },
      ...NO_REQUESTS,
    });

    const response = await thrown(load(await cookie(3600)));

    expect(response.headers.get("Location")).toBe("/login");
  });

  it("logs the visitor out when the API rejects the token for the week", async () => {
    stubApi({
      "/auth/me": { status: 200, body: ME },
      "/dashboard/profile": { status: 200, body: PROFILE },
      "/dashboard/chairs": { status: 200, body: [JOINED] },
      [`/dashboard/chairs/${JOINED.id}/appointments`]: { status: 401 },
      ...NOTHING_WAITING,
      ...NO_REQUESTS,
    });

    const response = await thrown(load(await cookie(3600)));

    expect(response.headers.get("Location")).toBe("/login");
  });

  it("hands the inbox the requests to join the worker's shops, as the worker", async () => {
    const fetchMock = stubApi({
      "/auth/me": { status: 200, body: ME },
      "/dashboard/profile": { status: 200, body: PROFILE },
      "/dashboard/chairs": { status: 200, body: [JOINED] },
      [`/dashboard/chairs/${JOINED.id}/appointments`]: { status: 200, body: WEEK },
      ...NOTHING_WAITING,
      "/dashboard/join-requests": { status: 200, body: [SQUIDWARD] },
    });

    const result = await load(await cookie(3600));

    expect(result.data.requests).toEqual([SQUIDWARD]);
    const [, init] = fetchMock.mock.calls.find(([url]) => url === `${API_URL}/dashboard/join-requests`)!;
    expect(init?.headers).toEqual({ Authorization: "Bearer access-1" });
  });

  it("opens the inbox for ?inbox, at the shop ?chair= names", async () => {
    stubApi({
      "/auth/me": { status: 200, body: ME },
      "/dashboard/profile": { status: 200, body: PROFILE },
      "/dashboard/chairs": { status: 200, body: [JOINED, FADE_LAB] },
      [`/dashboard/chairs/${FADE_LAB.id}/appointments`]: { status: 200, body: WEEK },
      ...NOTHING_WAITING,
      "/dashboard/join-requests": { status: 200, body: [SQUIDWARD] },
    });

    const result = await load(await cookie(3600), `?inbox&chair=${FADE_LAB.id}`);

    expect(result.data).toMatchObject({ inbox: true, chair: FADE_LAB, requests: [SQUIDWARD] });
  });

  it("opens a booking's card for ?booking=, from the week it already has", async () => {
    const fetchMock = stubApi({
      "/auth/me": { status: 200, body: ME },
      "/dashboard/profile": { status: 200, body: PROFILE },
      "/dashboard/chairs": { status: 200, body: [JOINED, FADE_LAB] },
      [`/dashboard/chairs/${FADE_LAB.id}/appointments`]: { status: 200, body: WEEK },
      ...NOTHING_WAITING,
      ...NO_REQUESTS,
    });

    const result = await load(await cookie(3600), `?booking=${CHRIS.id}&chair=${FADE_LAB.id}`);

    expect(result.data).toMatchObject({ booking: CHRIS.id, chair: FADE_LAB, week: WEEK });
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });

  it("asks for the week ?week= pages to, without the requests listed on this week only", async () => {
    const fetchMock = stubApi({
      "/auth/me": { status: 200, body: ME },
      "/dashboard/profile": { status: 200, body: PROFILE },
      "/dashboard/chairs": { status: 200, body: [JOINED] },
      [`/dashboard/chairs/${JOINED.id}/appointments?week=2`]: { status: 200, body: WEEK },
      ...NO_REQUESTS,
    });

    const result = await load(await cookie(3600), "?week=2");

    expect(result.data).toMatchObject({ chair: JOINED, week: WEEK, page: 2, bookingRequests: null });
    const asked = fetchMock.mock.calls.map(([url]) => String(url));
    expect(asked).toContain(`${API_URL}/dashboard/chairs/${JOINED.id}/appointments?week=2`);
    expect(asked.some((url) => url.includes("booking-requests"))).toBe(false);
  });

  it.each(["abc", "-1", "1.5", "53", "99"])("shows this week for ?week=%s", async (week) => {
    stubApi({
      "/auth/me": { status: 200, body: ME },
      "/dashboard/profile": { status: 200, body: PROFILE },
      "/dashboard/chairs": { status: 200, body: [JOINED] },
      [`/dashboard/chairs/${JOINED.id}/appointments`]: { status: 200, body: WEEK },
      ...nothingWaiting([JOINED]),
      ...NO_REQUESTS,
    });

    const result = await load(await cookie(3600), `?week=${week}`);

    expect(result.data).toMatchObject({ week: WEEK, page: 0, bookingRequests: NO_BOOKINGS });
  });

  it("logs the visitor out when the API rejects the token for the inbox", async () => {
    stubApi({
      "/auth/me": { status: 200, body: ME },
      "/dashboard/profile": { status: 200, body: PROFILE },
      "/dashboard/chairs": { status: 200, body: [JOINED] },
      [`/dashboard/chairs/${JOINED.id}/appointments`]: { status: 200, body: WEEK },
      ...NOTHING_WAITING,
      "/dashboard/join-requests": { status: 401 },
    });

    const response = await thrown(load(await cookie(3600)));

    expect(response.headers.get("Location")).toBe("/login");
  });

  it("renews a token with under a minute left before asking /auth/me", async () => {
    const fetchMock = stubApi({
      "/auth/refresh": { status: 200, body: RENEWED },
      "/auth/me": { status: 200, body: ME },
      "/dashboard/profile": { status: 200, body: PROFILE },
      "/dashboard/chairs": { status: 200, body: [] },
      ...NO_REQUESTS,
    });

    const result = await load(await cookie(30));

    const [[refreshUrl, refreshInit], [meUrl, meInit]] = fetchMock.mock.calls;
    expect(refreshUrl).toBe(`${API_URL}/auth/refresh`);
    expect(refreshInit?.method).toBe("POST");
    expect(JSON.parse(String(refreshInit?.body))).toEqual({ refresh_token: "refresh-1" });
    expect(meUrl).toBe(`${API_URL}/auth/me`);
    expect(meInit?.headers).toEqual({ Authorization: "Bearer access-2" });

    const setCookie = new Headers(result.init?.headers).get("Set-Cookie") ?? "";
    expect((await getSession(setCookie.split(";")[0])).data).toEqual(RENEWED);
  });

  it("logs the visitor out when the refresh token can't be traded", async () => {
    const fetchMock = stubApi({ "/auth/refresh": { status: 401 } });

    const response = await thrown(load(await cookie(30)));

    expect(response.headers.get("Location")).toBe("/login");
    expect(response.headers.get("Set-Cookie")).toContain("Expires=Thu, 01 Jan 1970");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("logs the visitor out when /auth/me rejects the token", async () => {
    stubApi({ "/auth/me": { status: 401 } });

    const response = await thrown(load(await cookie(3600)));

    expect(response.headers.get("Location")).toBe("/login");
    expect(response.headers.get("Set-Cookie")).toContain("Expires=Thu, 01 Jan 1970");
  });

  it("is a 503 when the API is unavailable", async () => {
    stubApi({ "/auth/me": { status: 503 } });

    const response = await thrown(load(await cookie(3600)));

    expect(response.status).toBe(503);
  });

  it("sends a worker who hasn't finished setup to /onboarding, keeping a renewed cookie", async () => {
    stubApi({
      "/auth/refresh": { status: 200, body: RENEWED },
      "/auth/me": { status: 200, body: { ...ME, is_live: false } },
      "/dashboard/profile": { status: 404 },
      "/dashboard/chairs": { status: 200, body: [] },
      "/dashboard/services": { status: 200, body: [] },
    });

    const response = await thrown(load(await cookie(30)));

    expect(response.headers.get("Location")).toBe("/onboarding");
    const setCookie = response.headers.get("Set-Cookie") ?? "";
    expect((await getSession(setCookie.split(";")[0])).data).toEqual(RENEWED);
  });

  it("lets in a worker waiting on their shop", async () => {
    const waiting = { ...ME, is_live: false };
    stubApi({
      "/auth/me": { status: 200, body: waiting },
      "/dashboard/profile": {
        status: 200,
        body: {
          slug: "ada-lovelace",
          first_name: "Ada",
          last_name: "Lovelace",
          bio: "",
          public_email: null,
          public_phone: null,
          is_active: false,
        },
      },
      "/dashboard/chairs": {
        status: 200,
        body: [
          {
            id: "0000000c-0000-4000-8000-000000000001",
            shop: { slug: "krusty-fadez", name: "Krusty Fadez" },
            is_active: false,
            declined_at: null,
            schedule_days: [
              {
                day_of_week: 1,
                start_minute: 540,
                end_minute: 1020,
                break_start_minute: null,
                break_end_minute: null,
              },
            ],
          },
        ],
      },
      "/dashboard/services": {
        status: 200,
        body: [
          {
            id: "0000000d-0000-4000-8000-000000000001",
            title: "Skin fade",
            description: "",
            price_cents: 3500,
            duration_min: 45,
            buffer_after_min: 0,
          },
        ],
      },
      ...NO_REQUESTS,
    });

    const result = await load(await cookie(3600));

    // No shop has accepted them yet, so there is no week or request to ask for.
    expect(result.data).toMatchObject({ editing: null, chair: null, week: null, bookingRequests: null });
  });

  it("sends a worker their shop declined to /onboarding, even with every step done", async () => {
    stubApi({
      "/auth/me": { status: 200, body: { ...ME, is_live: false } },
      "/dashboard/profile": { status: 200, body: { ...PROFILE, is_active: false } },
      "/dashboard/chairs": {
        status: 200,
        body: [{ ...WAITING, declined_at: "2026-10-30T13:00:00Z", schedule_days: [MONDAY] }],
      },
      "/dashboard/services": { status: 200, body: [SKIN_FADE] },
    });

    const response = await thrown(load(await cookie(3600)));

    expect(response.headers.get("Location")).toBe("/onboarding");
  });

  /** What the API holds for a live worker: a profile, a service, and these chairs, each with WEEK. */
  const saved = (chairs: MyChair[]) => ({
    "/auth/me": { status: 200, body: ME },
    "/dashboard/profile": { status: 200, body: PROFILE },
    "/dashboard/chairs": { status: 200, body: chairs },
    "/dashboard/services": { status: 200, body: [SKIN_FADE] },
    ...Object.fromEntries(
      chairs.map((c) => [`/dashboard/chairs/${c.id}/appointments`, { status: 200, body: WEEK }]),
    ),
    ...nothingWaiting(chairs),
    ...NO_REQUESTS,
  });

  it("opens the hours at the shop the worker has joined, over a request still waiting", async () => {
    const fetchMock = stubApi(saved([WAITING, JOINED]));

    const result = await load(await cookie(3600), "?edit=schedule");

    expect(result.data.editing).toEqual({ edit: "schedule", chairs: [WAITING, JOINED], chair: JOINED });
    // The chairs the setup read serve the week too.
    expect(fetchMock.mock.calls.filter(([url]) => url === `${API_URL}/dashboard/chairs`)).toHaveLength(1);
  });

  it("opens the hours at the shop ?chair= names", async () => {
    stubApi(saved([WAITING, JOINED]));

    const result = await load(await cookie(3600), `?edit=schedule&chair=${WAITING.id}`);

    expect(result.data.editing).toMatchObject({ edit: "schedule", chair: WAITING });
  });

  it("opens time off on the calendar of the shop the worker has joined, as the worker", async () => {
    const path = `/dashboard/time-off?chair=${JOINED.id}`;
    const fetchMock = stubApi({ ...saved([WAITING, JOINED]), [path]: { status: 200, body: TIME_OFF } });

    const result = await load(await cookie(3600), "?edit=time-off");

    expect(result.data.editing).toEqual({ edit: "time-off", chair: JOINED, timeOff: TIME_OFF });
    const [, init] = fetchMock.mock.calls.find(([url]) => url === `${API_URL}${path}`)!;
    expect(init?.headers).toEqual({ Authorization: "Bearer access-1" });
  });

  it("opens time off on the calendar of the shop ?chair= names", async () => {
    stubApi({
      ...saved([JOINED, FADE_LAB]),
      [`/dashboard/time-off?chair=${FADE_LAB.id}`]: { status: 200, body: TIME_OFF },
    });

    const result = await load(await cookie(3600), `?edit=time-off&chair=${FADE_LAB.id}`);

    expect(result.data.editing).toMatchObject({ edit: "time-off", chair: FADE_LAB });
  });

  it.each([
    { edit: "profile", editing: { edit: "profile", profile: PROFILE } },
    { edit: "services", editing: { edit: "services", services: [SKIN_FADE] } },
  ])("opens the $edit", async ({ edit, editing }) => {
    stubApi(saved([JOINED]));

    const result = await load(await cookie(3600), `?edit=${edit}`);

    expect(result.data.editing).toEqual(editing);
  });

  it("lists the week without asking for the services", async () => {
    const fetchMock = stubApi(saved([JOINED]));

    await load(await cookie(3600));

    expect(fetchMock.mock.calls.map(([url]) => url)).not.toContain(`${API_URL}/dashboard/services`);
  });

  it.each([
    { what: "a part it doesn't know", search: "?edit=billing", chairs: [JOINED] },
    { what: "hours without a current chair", search: "?edit=schedule", chairs: [] },
    { what: "time off without a current chair", search: "?edit=time-off", chairs: [] },
  ])("opens nothing for $what", async ({ search, chairs }) => {
    stubApi(saved(chairs));

    const result = await load(await cookie(3600), search);

    expect(result.data.editing).toBeNull();
  });
});

describe("dashboard action", () => {
  /** What the profile form posts. */
  const PROFILE_FORM = {
    intent: "worker-profile",
    slug: "ada-cuts",
    first_name: "Ada",
    last_name: "Lovelace",
    bio: "Fades and beard work.",
    public_email: "ada@example.com",
    public_phone: "+15125550100",
  };
  /** What the hours form posts with Monday on. */
  const HOURS_FORM = {
    intent: "worker-hours",
    chair: JOINED.id,
    "open-1": "on",
    "start-1": "09:00",
    "end-1": "17:00",
    "break-start-1": "",
    "break-end-1": "",
  };
  /** What the services form posts with one saved service. */
  const SERVICES_FORM = {
    intent: "worker-services",
    service: SKIN_FADE.id,
    [`id-${SKIN_FADE.id}`]: SKIN_FADE.id,
    [`title-${SKIN_FADE.id}`]: "Skin fade",
    [`description-${SKIN_FADE.id}`]: "Includes lineup.",
    [`price-${SKIN_FADE.id}`]: "35.00",
    [`duration-${SKIN_FADE.id}`]: "45",
    [`buffer-${SKIN_FADE.id}`]: "10",
  };

  /** The real action, called the way the dialog's Save would call it from `search`. */
  const post = async (fields: Record<string, string> | string[][], search = "") =>
    action({
      request: new Request(`http://localhost/dashboard${search}`, {
        method: "POST",
        headers: { Cookie: await cookie(3600) },
        body: new URLSearchParams(fields),
      }),
    } as Parameters<typeof action>[0]);

  it.each([
    { form: "profile", fields: PROFILE_FORM, path: "/dashboard/profile", body: PROFILE },
    { form: "hours", fields: HOURS_FORM, path: `/dashboard/chairs/${JOINED.id}/schedule`, body: [MONDAY] },
    { form: "services", fields: SERVICES_FORM, path: "/dashboard/services", body: [SKIN_FADE] },
  ])("PUTs the $form form as the user, then closes the dialog", async ({ fields, path, body }) => {
    const fetchMock = stubApi({ [path]: { status: 200, body } });

    const response = await post(fields);

    expect((response as Response).headers.get("Location")).toBe("/dashboard");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${API_URL}${path}`);
    expect(init?.method).toBe("PUT");
    expect(init?.headers).toEqual({ Authorization: "Bearer access-1", "Content-Type": "application/json" });
  });

  it("closes the dialog onto the shop the dashboard was showing", async () => {
    stubApi({ "/dashboard/profile": { status: 200, body: PROFILE } });

    const response = await post(PROFILE_FORM, `?edit=profile&chair=${FADE_LAB.id}`);

    expect((response as Response).headers.get("Location")).toBe(`/dashboard?chair=${FADE_LAB.id}`);
  });

  it("closes the dialog onto the week the dashboard was showing", async () => {
    stubApi({ "/dashboard/profile": { status: 200, body: PROFILE } });

    const response = await post(PROFILE_FORM, `?edit=profile&chair=${FADE_LAB.id}&week=3`);

    expect((response as Response).headers.get("Location")).toBe(`/dashboard?chair=${FADE_LAB.id}&week=3`);
  });

  it("keeps the dialog open with the API's refusal", async () => {
    stubApi({ "/dashboard/profile": { status: 409 } });

    const result = await post(PROFILE_FORM);

    expect(result).toMatchObject({ data: { error: "That link is taken, try another" }, init: { status: 409 } });
  });

  it.each([
    { state: "on", posted: ["false", "true"], sent: true },
    { state: "off", posted: ["false"], sent: false },
  ])("PUTs auto_accept as $sent when the switch is $state", async ({ posted, sent }) => {
    const fetchMock = stubApi({ "/dashboard/profile": { status: 200, body: PROFILE } });

    await post([...Object.entries(PROFILE_FORM), ...posted.map((v) => ["auto_accept", v])]);

    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(String(init?.body))).toMatchObject({ auto_accept: sent });
  });

  it("leaves auto_accept out when the form has no switch", async () => {
    const fetchMock = stubApi({ "/dashboard/profile": { status: 200, body: PROFILE } });

    await post(PROFILE_FORM);

    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(String(init?.body))).not.toHaveProperty("auto_accept");
  });

  it.each(["connect-shop", "go-live"])("refuses the %s form without calling the API", async (intent) => {
    const fetchMock = stubApi({});

    const response = await thrown(post({ intent, slug: "krusty-fadez" }));

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("logs the visitor out when the API rejects the token", async () => {
    stubApi({ "/dashboard/profile": { status: 401 } });

    const response = await thrown(post(PROFILE_FORM));

    expect(response.headers.get("Location")).toBe("/login");
  });

  it("PUTs an edit under the service's own id, price in cents", async () => {
    const fetchMock = stubApi({ "/dashboard/services": { status: 200, body: [SKIN_FADE] } });

    await post({
      ...SERVICES_FORM,
      [`title-${SKIN_FADE.id}`]: "Zero fade",
      [`price-${SKIN_FADE.id}`]: "99.50",
    });

    const [, init] = fetchMock.mock.calls[0];
    expect(JSON.parse(String(init?.body))).toEqual({
      services: [{ ...SKIN_FADE, title: "Zero fade", price_cents: 9950 }],
    });
  });

  it("keeps the dialog open when the API refuses the services", async () => {
    stubApi({ "/dashboard/services": { status: 422, body: { detail: "Every service needs a name" } } });

    const result = await post(SERVICES_FORM);

    expect(result).toMatchObject({ data: { error: "Every service needs a name" }, init: { status: 422 } });
  });

  it("logs the visitor out when the API rejects the token for the services", async () => {
    stubApi({ "/dashboard/services": { status: 401 } });

    const response = await thrown(post(SERVICES_FORM));

    expect(response.headers.get("Location")).toBe("/login");
  });

  it("sends a visitor without the cookie to /login instead of saving the services", async () => {
    const fetchMock = stubApi({});

    const response = await thrown(
      action({
        request: new Request("http://localhost/dashboard", {
          method: "POST",
          body: new URLSearchParams(SERVICES_FORM),
        }),
      } as Parameters<typeof action>[0]),
    );

    expect(response.headers.get("Location")).toBe("/login");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  /** What a request's Accept posts from its row. */
  const ANSWER = { intent: "answer-request", appointment: CHRIS.id, status: "ACCEPTED" };
  const ANSWER_PATH = `/dashboard/appointments/${CHRIS.id}/status`;

  it.each(["ACCEPTED", "REJECTED"])("PUTs a request's answer of %s as the user, and stays on the page", async (status) => {
    const fetchMock = stubApi({ [ANSWER_PATH]: { status: 200, body: { ...CHRIS, status } } });

    const result = await post({ ...ANSWER, status });

    expect(result).not.toBeInstanceOf(Response);
    expect(result).toMatchObject({ data: { error: null } });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${API_URL}${ANSWER_PATH}`);
    expect(init?.method).toBe("PUT");
    expect(init?.headers).toEqual({ Authorization: "Bearer access-1", "Content-Type": "application/json" });
    expect(JSON.parse(String(init?.body))).toEqual({ status });
  });

  it("hands back a refused answer without an error status, so the week still reloads", async () => {
    stubApi({ [ANSWER_PATH]: { status: 409 } });

    const result = await post(ANSWER);

    expect(result).toMatchObject({ data: { error: "This request was already answered" } });
    expect((result as { init?: ResponseInit }).init?.status).toBeUndefined();
  });

  it("logs the visitor out when the API rejects the token for an answer", async () => {
    stubApi({ [ANSWER_PATH]: { status: 401 } });

    const response = await thrown(post(ANSWER));

    expect(response.headers.get("Location")).toBe("/login");
  });

  /** What a join request's Accept posts from its row in the inbox. */
  const JOIN_ANSWER = { intent: "answer-join-request", chair: SQUIDWARD.id, status: "ACCEPTED" };
  const JOIN_ANSWER_PATH = `/dashboard/join-requests/${SQUIDWARD.id}`;

  it.each(["ACCEPTED", "REJECTED"])("PUTs a join request's answer of %s as the user, and stays on the page", async (status) => {
    const fetchMock = stubApi({ [JOIN_ANSWER_PATH]: { status: 200, body: { id: SQUIDWARD.id, status } } });

    const result = await post({ ...JOIN_ANSWER, status });

    expect(result).not.toBeInstanceOf(Response);
    expect(result).toMatchObject({ data: { error: null, conflicts: null } });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${API_URL}${JOIN_ANSWER_PATH}`);
    expect(init?.method).toBe("PUT");
    expect(init?.headers).toEqual({ Authorization: "Bearer access-1", "Content-Type": "application/json" });
    expect(JSON.parse(String(init?.body))).toEqual({ status });
  });

  it.each([
    { status: 409, error: "This request was already answered" },
    { status: 404, error: "This request was withdrawn or already declined" },
    { status: 503, error: "Could not send your answer, please try again" },
  ])("hands back a refused join answer ($status) without an error status", async ({ status, error }) => {
    stubApi({ [JOIN_ANSWER_PATH]: { status } });

    const result = await post(JOIN_ANSWER);

    expect(result).toMatchObject({ data: { error } });
    expect((result as { init?: ResponseInit }).init?.status).toBeUndefined();
  });

  it("logs the visitor out when the API rejects the token for a join answer", async () => {
    stubApi({ [JOIN_ANSWER_PATH]: { status: 401 } });

    const response = await thrown(post(JOIN_ANSWER));

    expect(response.headers.get("Location")).toBe("/login");
  });

  /** What the time off form posts: AWAY as saved, a new Friday, and a new row left blank. */
  const TIME_OFF_FORM = [
    ["intent", "worker-time-off"],
    ["chair", JOINED.id],
    ["stretch", AWAY.id],
    [`id-${AWAY.id}`, AWAY.id],
    [`first-${AWAY.id}`, AWAY.first_day],
    [`last-${AWAY.id}`, AWAY.last_day],
    ["stretch", "new-1"],
    ["id-new-1", ""],
    ["first-new-1", "2026-11-06"],
    ["last-new-1", "2026-11-06"],
    ["stretch", "new-2"],
    ["id-new-2", ""],
    ["first-new-2", ""],
    ["last-new-2", ""],
  ];
  const TIME_OFF_PATH = `/dashboard/time-off?chair=${JOINED.id}`;

  it("PUTs the time off as the user, skipping the blank row, then closes the dialog", async () => {
    const fetchMock = stubApi({ [TIME_OFF_PATH]: { status: 200, body: { ...TIME_OFF, conflicts: [] } } });

    const response = await post(TIME_OFF_FORM, `?edit=time-off&chair=${JOINED.id}`);

    expect((response as Response).headers.get("Location")).toBe(`/dashboard?chair=${JOINED.id}`);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${API_URL}${TIME_OFF_PATH}`);
    expect(init?.method).toBe("PUT");
    expect(init?.headers).toEqual({ Authorization: "Bearer access-1", "Content-Type": "application/json" });
    expect(JSON.parse(String(init?.body))).toEqual({
      stretches: [
        { id: AWAY.id, first_day: "2026-11-02", last_day: "2026-11-03" },
        { id: null, first_day: "2026-11-06", last_day: "2026-11-06" },
      ],
    });
  });

  it("keeps the dialog open on the bookings saved time off falls on, without an error status", async () => {
    stubApi({ [TIME_OFF_PATH]: { status: 200, body: TIME_OFF } });

    const result = await post(TIME_OFF_FORM);

    expect(result).not.toBeInstanceOf(Response);
    expect(result).toMatchObject({ data: { error: null, conflicts: [ETHAN_AWAY] } });
    expect((result as { init?: ResponseInit }).init?.status).toBeUndefined();
  });

  it.each([
    { status: 422, error: "Check your dates, then try again" },
    { status: 404, error: "Choose your shop first" },
    { status: 503, error: "Could not save your time off, please try again" },
  ])("keeps the dialog open on time off the API refuses with $status", async ({ status, error }) => {
    stubApi({ [TIME_OFF_PATH]: { status } });

    const result = await post(TIME_OFF_FORM);

    expect(result).toMatchObject({ data: { error, conflicts: null }, init: { status } });
  });

  it("logs the visitor out when the API rejects the token for time off", async () => {
    stubApi({ [TIME_OFF_PATH]: { status: 401 } });

    const response = await thrown(post(TIME_OFF_FORM));

    expect(response.headers.get("Location")).toBe("/login");
  });
});

describe("dashboard page", () => {
  /** What the stand-in loader opens for ?edit= and ?chair=, the first chair by default. */
  function editingAt(url: string, chairs: MyChair[], timeOff: MyTimeOff, services: MyService[]): Editing | null {
    const params = new URL(url).searchParams;
    const chair = chairs.find((c) => c.id === params.get("chair")) ?? chairs[0];
    switch (params.get("edit")) {
      case "profile":
        return { edit: "profile", profile: PROFILE };
      case "schedule":
        return { edit: "schedule", chairs, chair };
      case "services":
        return { edit: "services", services };
      case "time-off":
        return { edit: "time-off", chair, timeOff };
      default:
        return null;
    }
  }

  /**
   * The real route component, with a stand-in action and a stand-in loader that
   * follows the URL: the week is at the shop ?chair= names, else the first joined.
   * An answer lands in the stand-in's copy of the week unless it's refused, or
   * hangs, and the action answers it with data the way the real one does. An
   * answered booking or join request leaves the stand-in's list, as it leaves the
   * API's. Time off saved over `conflicts` is answered with them, as the real action does.
   */
  function renderPage(
    url = "/dashboard",
    {
      chairs = [JOINED],
      week = WEEK,
      bookingRequests = REQUESTS,
      timeOff = TIME_OFF,
      services = [SKIN_FADE],
      requests = [],
      conflicts,
      refusal,
      hang = false,
    }: {
      chairs?: MyChair[];
      week?: MyWeek;
      bookingRequests?: MyBookingRequests;
      timeOff?: MyTimeOff;
      services?: MyService[];
      requests?: JoinRequest[];
      conflicts?: TimeOffConflict[];
      refusal?: string;
      hang?: boolean;
    } = {},
  ) {
    const posted: FormData[] = [];
    let current = week;
    let waitingOnAnswer = bookingRequests;
    let waitingToJoin = requests;
    const pageAction = vi.fn(async ({ request }: { request: Request }) => {
      const form = await request.formData();
      posted.push(form);
      if (form.get("intent") === "answer-join-request") {
        if (hang) return new Promise<never>(() => {});
        if (refusal) return { error: refusal, conflicts: null };
        waitingToJoin = waitingToJoin.filter((r) => r.id !== form.get("chair"));
        return { error: null, conflicts: null };
      }
      if (form.get("intent") === "answer-request") {
        if (hang) return new Promise<never>(() => {});
        if (refusal) return { error: refusal };
        const status = form.get("status") as AppointmentStatus;
        current = {
          ...current,
          days: current.days.map((d) => ({
            ...d,
            appointments: d.appointments.map((a) => (a.id === form.get("appointment") ? { ...a, status } : a)),
          })),
        };
        waitingOnAnswer = {
          ...waitingOnAnswer,
          requests: waitingOnAnswer.requests.filter((a) => a.id !== form.get("appointment")),
        };
        return { error: null };
      }
      if (form.get("intent") === "worker-time-off" && conflicts) return { error: null, conflicts };
      return refusal ? data({ error: refusal }, { status: 409 }) : redirect("/dashboard");
    });
    const Stub = createRoutesStub([
      {
        path: "/dashboard",
        Component: DashboardRoute,
        loader: ({ request }: { request: Request }) => {
          const shops = chairs.filter((c) => c.is_active);
          const params = new URL(request.url).searchParams;
          const chair = shops.find((c) => c.id === params.get("chair")) ?? shops.at(0) ?? null;
          return {
            editing: editingAt(request.url, chairs, timeOff, services),
            inbox: params.has("inbox"),
            booking: params.get("booking"),
            chairs,
            chair,
            week: chair && current,
            page: pageOf(params),
            bookingRequests: chair && pageOf(params) === 0 ? waitingOnAnswer : null,
            requests: waitingToJoin,
          };
        },
        action: pageAction,
      },
    ]);
    render(<Stub initialEntries={[url]} />);
    return { user: userEvent.setup(), posted };
  }

  const opened = (name: string) => screen.findByRole("dialog", { name });
  /** The day card whose heading starts with `title`. */
  const card = async (title: string) =>
    (await screen.findByRole("heading", { level: 2, name: new RegExp(`^${title}`) })).closest("section")!;

  it("lists the requests waiting, then the week, under Upcoming appointments", async () => {
    renderPage();

    expect(await screen.findByRole("heading", { level: 1, name: "Upcoming appointments" })).toBeInTheDocument();
    expect(within(await card("Requests")).getByText(/your response/)).toHaveTextContent("3 need your response");
    const [requests, ...days] = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(requests).toBe("Requests");
    expect(days.slice(0, 7)).toEqual([
      "Today Friday, October 30",
      "Tomorrow Saturday, October 31",
      "Sunday November 1",
      "Monday November 2",
      "Tuesday November 3",
      "Wednesday November 4",
      "Thursday November 5",
    ]);
    expectHeadingOutline();
  });

  it("shows an empty inbox while nobody is asking to join, linked at the shop showing", async () => {
    renderPage();

    const inbox = await screen.findByRole("link", { name: "Inbox" });
    expect(inbox).toHaveTextContent(/^$/);
    expect(inbox).toHaveAttribute("href", `/dashboard?inbox&chair=${JOINED.id}`);
  });

  it.each([
    { n: 1, name: "Inbox, 1 request", badge: "1" },
    { n: 3, name: "Inbox, 3 requests", badge: "3" },
    { n: 12, name: "Inbox, 12 requests", badge: "9+" },
  ])("counts $n waiting on the inbox", async ({ n, name, badge }) => {
    renderPage("/dashboard", { requests: asking(n) });

    expect(await screen.findByRole("link", { name })).toHaveTextContent(badge);
  });

  /** Squidward with a phone too, so both contact links show. */
  const REACHABLE = { ...SQUIDWARD, worker: { ...SQUIDWARD.worker, public_phone: "+16925559003" } };

  it("opens the inbox from its button, with who wants to join and how to reach them", async () => {
    const { user } = renderPage("/dashboard", { requests: [REACHABLE] });

    await user.click(await screen.findByRole("link", { name: "Inbox, 1 request" }));

    const inbox = within(await opened("Inbox"));
    expect(inbox.getByText("Squidward Tentacles")).toBeInTheDocument();
    expect(inbox.getByText("Wants to join Regular Cutz")).toBeInTheDocument();
    expect(inbox.getByText("Clarinet player, reluctant barber.")).toBeInTheDocument();
    expect(inbox.getByRole("link", { name: "+16925559003" })).toHaveAttribute("href", "tel:+16925559003");
    expect(inbox.getByRole("link", { name: "squidward@example.com" })).toHaveAttribute(
      "href",
      "mailto:squidward@example.com",
    );
    expect(inbox.getByRole("button", { name: "Accept Squidward Tentacles at Regular Cutz" })).toBeInTheDocument();
  });

  it("says so when nobody is waiting", async () => {
    renderPage("/dashboard?inbox");

    const inbox = within(await opened("Inbox"));
    expect(inbox.getByRole("heading", { level: 3, name: "Nothing waiting" })).toBeInTheDocument();
    expect(inbox.queryByRole("listitem")).not.toBeInTheDocument();
  });

  it("accepts from the inbox, keeps the row to show it, and clears the badge", async () => {
    const { user, posted } = renderPage("/dashboard?inbox", { requests: [SQUIDWARD] });
    const inbox = within(await opened("Inbox"));

    await user.click(inbox.getByRole("button", { name: "Accept Squidward Tentacles at Regular Cutz" }));

    expect(await inbox.findByText("Squidward joined Regular Cutz")).toBeInTheDocument();
    expect(inbox.getByText("Accepted")).toBeInTheDocument();
    expect(inbox.queryByRole("button", { name: /Squidward/ })).not.toBeInTheDocument();
    expect(posted).toHaveLength(1);
    expect(Object.fromEntries(posted[0])).toEqual({
      intent: "answer-join-request",
      chair: SQUIDWARD.id,
      status: "ACCEPTED",
    });
    expect(screen.getByRole("link", { name: "Inbox", hidden: true })).toHaveTextContent(/^$/);
  });

  it("asks before declining, with focus on Keep, and Keep puts the buttons back", async () => {
    const { user, posted } = renderPage("/dashboard?inbox", { requests: [SQUIDWARD] });
    const inbox = within(await opened("Inbox"));

    await user.click(inbox.getByRole("button", { name: "Decline Squidward Tentacles at Regular Cutz" }));

    const keep = inbox.getByRole("button", { name: "Keep the request from Squidward Tentacles" });
    expect(keep).toHaveFocus();
    expect(inbox.getByRole("button", { name: "Decline the request from Squidward Tentacles" })).toBeInTheDocument();
    expect(inbox.queryByRole("button", { name: /^Accept/ })).not.toBeInTheDocument();

    await user.click(keep);

    expect(inbox.getByRole("button", { name: "Decline Squidward Tentacles at Regular Cutz" })).toHaveFocus();
    expect(inbox.getByRole("button", { name: "Accept Squidward Tentacles at Regular Cutz" })).toBeInTheDocument();
    expect(posted).toHaveLength(0);
  });

  it("declines once confirmed, then shows it declined", async () => {
    const { user, posted } = renderPage("/dashboard?inbox", { requests: [SQUIDWARD] });
    const inbox = within(await opened("Inbox"));

    await user.click(inbox.getByRole("button", { name: "Decline Squidward Tentacles at Regular Cutz" }));
    await user.click(inbox.getByRole("button", { name: "Decline the request from Squidward Tentacles" }));

    expect(await inbox.findByText("Squidward can ask again")).toBeInTheDocument();
    expect(inbox.getByText("Declined")).toBeInTheDocument();
    expect(Object.fromEntries(posted[0])).toMatchObject({ chair: SQUIDWARD.id, status: "REJECTED" });
  });

  it("shows a refused join answer on its own row, with the buttons still there", async () => {
    const { user } = renderPage("/dashboard?inbox", {
      requests: asking(2),
      refusal: "This request was already answered",
    });
    const inbox = within(await opened("Inbox"));
    const [first] = inbox.getAllByRole("listitem");

    await user.click(within(first).getAllByRole("button", { name: /^Accept/ })[0]);

    expect(await within(first).findByRole("alert")).toHaveTextContent("This request was already answered");
    expect(inbox.getAllByRole("alert")).toHaveLength(1);
    expect(within(first).getByRole("button", { name: /^Accept/ })).toBeInTheDocument();
    expect(inbox.queryByText("Accepted")).not.toBeInTheDocument();
  });

  it("closes the inbox on Done, keeping the shop showing", async () => {
    const { user } = renderPage(`/dashboard?inbox&chair=${FADE_LAB.id}`, { chairs: [JOINED, FADE_LAB] });
    const inbox = await opened("Inbox");

    await user.click(within(inbox).getByRole("button", { name: "Done" }));

    await waitFor(() => expect(inbox).not.toBeInTheDocument());
    const shops = screen.getByRole("navigation", { name: "Shops" });
    expect(within(shops).getByRole("link", { name: "Fade Lab" })).toHaveAttribute("aria-current", "true");
  });

  it("closes the inbox on Escape", async () => {
    renderPage("/dashboard?inbox");
    const inbox = await opened("Inbox");

    // jsdom doesn't turn Escape into the cancel event a browser fires at the dialog.
    fireEvent(inbox, new Event("cancel", { cancelable: true }));

    await waitFor(() => expect(inbox).not.toBeInTheDocument());
  });

  it("shows each booking's time, length, client, service, price, and status on the shop's clock", async () => {
    renderPage();
    const today = await card("Today");

    expect(within(today).getByText("3 appointments")).toBeInTheDocument();
    const rows = within(today).getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    const daniel = within(rows[0]);
    // ICU puts a narrow no-break space before AM and PM.
    expect(daniel.getByText(/^9:00\sAM$/)).toBeInTheDocument();
    expect(daniel.getByText("45 min")).toBeInTheDocument();
    expect(daniel.getByText("Daniel Kim")).toBeInTheDocument();
    expect(daniel.getByText("Skin fade")).toBeInTheDocument();
    expect(daniel.getByText("$35.00")).toBeInTheDocument();
    expect(daniel.getByText("Accepted")).toBeInTheDocument();
    expect(within(rows[2]).getByText("Rejected")).toBeInTheDocument();
    // Monday is after the clocks go back, and still reads as 9:30.
    expect(within(await card("Monday")).getByText(/^9:30\sAM$/)).toBeInTheDocument();
  });

  it("offers Accept and Reject on requests only", async () => {
    renderPage();
    const today = await card("Today");

    expect(within(today).getByRole("button", { name: /^Accept Chris Alvarez at 10:00\sAM$/ })).toBeInTheDocument();
    expect(within(today).getByRole("button", { name: /^Reject Chris Alvarez at 10:00\sAM$/ })).toBeInTheDocument();
    expect(within(today).getAllByRole("button")).toHaveLength(2);
    // Chris and Ethan in their day cards, and again with Maya under Requests.
    expect(screen.getAllByRole("button", { name: /^Accept / })).toHaveLength(5);
    expect(screen.queryByRole("button", { name: /cancel/i })).not.toBeInTheDocument();
  });

  it("accepts a request in place, shows it accepted, and drops it from Requests", async () => {
    const { user, posted } = renderPage();
    const today = await card("Today");

    await user.click(within(today).getByRole("button", { name: /^Accept Chris Alvarez/ }));

    await waitFor(() => expect(within(today).queryByRole("button", { name: /Chris Alvarez/ })).not.toBeInTheDocument());
    expect(posted).toHaveLength(1);
    expect(Object.fromEntries(posted[0])).toEqual({
      intent: "answer-request",
      appointment: CHRIS.id,
      status: "ACCEPTED",
    });
    expect(within(today).getAllByText("Accepted")).toHaveLength(2);
    const requests = await card("Requests");
    expect(within(requests).queryByText("Chris Alvarez")).not.toBeInTheDocument();
    expect(within(requests).getByText(/your response/)).toHaveTextContent("2 need your response");
  });

  it("asks before rejecting, with focus on Keep, and Keep puts the buttons back", async () => {
    const { user, posted } = renderPage();
    const today = await card("Today");

    await user.click(within(today).getByRole("button", { name: /^Reject Chris Alvarez/ }));

    const keep = within(today).getByRole("button", { name: /^Keep request from Chris Alvarez at 10:00\sAM$/ });
    expect(keep).toHaveFocus();
    expect(
      within(today).getByRole("button", { name: /^Reject request from Chris Alvarez at 10:00\sAM$/ }),
    ).toBeInTheDocument();
    expect(within(today).queryByRole("button", { name: /^Accept Chris/ })).not.toBeInTheDocument();

    await user.click(keep);

    expect(within(today).getByRole("button", { name: /^Reject Chris Alvarez/ })).toHaveFocus();
    expect(within(today).getByRole("button", { name: /^Accept Chris Alvarez/ })).toBeInTheDocument();
    expect(posted).toHaveLength(0);
  });

  it("rejects a request once confirmed, then shows it rejected", async () => {
    const { user, posted } = renderPage();
    const today = await card("Today");

    await user.click(within(today).getByRole("button", { name: /^Reject Chris Alvarez/ }));
    await user.click(within(today).getByRole("button", { name: /^Reject request from Chris Alvarez/ }));

    await waitFor(() => expect(within(today).queryByRole("button", { name: /Chris Alvarez/ })).not.toBeInTheDocument());
    expect(posted).toHaveLength(1);
    expect(posted[0].get("appointment")).toBe(CHRIS.id);
    expect(posted[0].get("status")).toBe("REJECTED");
    expect(within(today).getAllByText("Rejected")).toHaveLength(2);
  });

  it("shows a refused answer on its own row", async () => {
    const { user } = renderPage("/dashboard", { refusal: "This request was already answered" });
    const today = await card("Today");

    await user.click(within(today).getByRole("button", { name: /^Accept Chris Alvarez/ }));

    const chris = within(today).getAllByRole("listitem")[1];
    expect(await within(chris).findByRole("alert")).toHaveTextContent("This request was already answered");
    expect(within(today).getAllByRole("alert")).toHaveLength(1);
  });

  it("shows an answer sending, and takes no second answer meanwhile", async () => {
    const { user } = renderPage("/dashboard", { hang: true });
    const today = await card("Today");
    const accept = within(today).getByRole("button", { name: /^Accept Chris Alvarez/ });

    await user.click(accept);

    expect(await within(accept).findByRole("status", { name: "Accepting…" })).toBeInTheDocument();
    expect(accept).toHaveAttribute("aria-busy", "true");
    expect(within(today).getByRole("button", { name: /^Reject Chris Alvarez/ })).toBeDisabled();
  });

  it("opens a booking's card from its row, with how to reach the client", async () => {
    const { user } = renderPage();

    await user.click(await screen.findByRole("link", { name: /^View Daniel Kim at 9:00\sAM$/ }));

    const sheet = within(await opened("Daniel Kim"));
    expect(sheet.getByText("Accepted")).toBeInTheDocument();
    expect(sheet.getByRole("link", { name: "(310) 555-0101" })).toHaveAttribute("href", "tel:+13105550101");
    expect(sheet.getByRole("link", { name: "daniel@example.com" })).toHaveAttribute(
      "href",
      "mailto:daniel@example.com",
    );
    expect(sheet.getByText(`"skin fade" or "low taper", keep the length on top`)).toBeInTheDocument();
    expect(sheet.getByText("Friday, October 30")).toBeInTheDocument();
    expect(sheet.getByText(/^9:00\sAM – 9:45\sAM$/)).toBeInTheDocument();
    expect(sheet.getByText("Skin fade")).toBeInTheDocument();
    expect(sheet.getByText("45 min")).toBeInTheDocument();
    expect(sheet.getByText("10 min")).toBeInTheDocument();
    expect(sheet.getByText("$35.00")).toBeInTheDocument();
    expect(sheet.getByText(/^Oct 28, 3:15\sPM$/)).toBeInTheDocument();
    expect(sheet.queryByText("Request expires")).not.toBeInTheDocument();
  });

  it("copies the client's phone and email from the card", async () => {
    const { user } = renderPage(`/dashboard?booking=${DANIEL.id}`);
    const sheet = within(await opened("Daniel Kim"));

    await user.click(sheet.getByRole("button", { name: "Copy phone number" }));
    expect(await navigator.clipboard.readText()).toBe("(310) 555-0101");
    expect(sheet.getAllByRole("status").map((s) => s.textContent)).toEqual(["Copied", ""]);

    await user.click(sheet.getByRole("button", { name: "Copy email" }));
    expect(await navigator.clipboard.readText()).toBe("daniel@example.com");
    expect(sheet.getAllByRole("status")[1]).toHaveTextContent("Copied");
  });

  it("ends the card with a primary Done and no Call", async () => {
    renderPage(`/dashboard?booking=${DANIEL.id}`);

    const sheet = within(await opened("Daniel Kim"));
    expect(sheet.getByRole("button", { name: "Done" })).toHaveClass("bg-primary");
    expect(sheet.queryByRole("link", { name: /^Call/ })).not.toBeInTheDocument();
  });

  it("says Not provided for what the client skipped, and when a request expires", async () => {
    renderPage(`/dashboard?booking=${CHRIS.id}`);

    const sheet = within(await opened("Chris Alvarez"));
    expect(sheet.getAllByText("Not provided")).toHaveLength(2);
    expect(sheet.getByRole("button", { name: "Copy phone number" })).toBeInTheDocument();
    expect(sheet.queryByRole("button", { name: "Copy email" })).not.toBeInTheDocument();
    expect(sheet.getByRole("link", { name: "+447700900123" })).toHaveAttribute("href", "tel:+447700900123");
    expect(sheet.getByText("None")).toBeInTheDocument();
    expect(sheet.getByText("Request expires")).toBeInTheDocument();
    expect(sheet.getByText(/^Oct 30, 8:30\sAM$/)).toBeInTheDocument();
    expect(sheet.queryByRole("button", { name: /^(Accept|Reject)/ })).not.toBeInTheDocument();
  });

  it("links each row to its card at the shop showing, and closes the card on Done", async () => {
    const { user } = renderPage(`/dashboard?chair=${FADE_LAB.id}`, { chairs: [JOINED, FADE_LAB] });
    const row = await screen.findByRole("link", { name: /^View Ethan Brooks at/ });
    expect(row).toHaveAttribute("href", `/dashboard?booking=${ETHAN.id}&chair=${FADE_LAB.id}`);

    await user.click(row);
    const sheet = await opened("Ethan Brooks");
    await user.click(within(sheet).getByRole("button", { name: "Done" }));

    await waitFor(() => expect(sheet).not.toBeInTheDocument());
    const shops = screen.getByRole("navigation", { name: "Shops" });
    expect(within(shops).getByRole("link", { name: "Fade Lab" })).toHaveAttribute("aria-current", "true");
  });

  it("answers from the row without opening its card", async () => {
    const { user, posted } = renderPage();
    const today = await card("Today");

    await user.click(within(today).getByRole("button", { name: /^Accept Chris Alvarez/ }));

    await waitFor(() => expect(posted).toHaveLength(1));
    expect(screen.queryByRole("dialog", { name: "Chris Alvarez" })).not.toBeInTheDocument();
  });

  it("opens no card for a booking no longer listed", async () => {
    renderPage("/dashboard?booking=00000007-0000-4000-8000-000000000009");

    await screen.findByRole("heading", { level: 1, name: "Upcoming appointments" });
    // The site menu is a dialog too, so only it is left.
    expect(screen.getAllByRole("dialog", { hidden: true }).map((d) => d.getAttribute("aria-label"))).toEqual([
      "Menu",
    ]);
  });

  it("says when a day has nothing booked yet, and when it's a day off", async () => {
    renderPage();

    expect(within(await card("Tomorrow")).getByText("No appointments yet")).toBeInTheDocument();
    const sunday = await card("Sunday");
    expect(within(sunday).getByText("Day off")).toBeInTheDocument();
    expect(within(sunday).queryByRole("list")).not.toBeInTheDocument();
  });

  it("says when nothing is booked today, and still lists bookings on a day off", async () => {
    const saturday = { ...DANIEL, starts_at: "2026-10-31T16:00:00Z" };
    renderPage("/dashboard", {
      week: { ...WEEK, days: [day("2026-10-30"), day("2026-10-31", [saturday], true), ...WEEK.days.slice(2)] },
    });

    expect(within(await card("Today")).getByText("No appointments today yet")).toBeInTheDocument();
    const tomorrow = await card("Tomorrow");
    expect(within(tomorrow).getByText("Daniel Kim")).toBeInTheDocument();
    expect(within(tomorrow).queryByText("Day off")).not.toBeInTheDocument();
  });

  it("counts a single request in the singular", async () => {
    renderPage("/dashboard", { bookingRequests: { ...REQUESTS, requests: [LATER] } });

    expect(within(await card("Requests")).getByText(/your response/)).toHaveTextContent("1 needs your response");
  });

  it("leaves out Requests when nothing is waiting on the worker", async () => {
    renderPage("/dashboard", { bookingRequests: NO_BOOKINGS });

    await screen.findByRole("heading", { level: 1, name: "Upcoming appointments" });
    expect(screen.queryByRole("heading", { name: "Requests" })).not.toBeInTheDocument();
    expect(screen.queryByText(/your response/)).not.toBeInTheDocument();
  });

  it("lists every request waiting, soonest first, with its day and when it expires", async () => {
    renderPage();
    const rows = within(await card("Requests")).getAllByRole("listitem");

    expect(rows.map((r) => within(r).getByRole("link").textContent)).toEqual([
      "Chris Alvarez",
      "Ethan Brooks",
      "Maya Patel",
    ]);
    const maya = within(rows[2]);
    expect(maya.getByText("Fri, Nov 20")).toBeInTheDocument();
    expect(maya.getByText(/^10:00\sAM$/)).toBeInTheDocument();
    expect(maya.getByText("45 min")).toBeInTheDocument();
    expect(maya.getByText("Skin fade")).toBeInTheDocument();
    expect(maya.getByText("Pending")).toBeInTheDocument();
    expect(maya.getByText(/^Expires Oct 31, 12:00\sPM$/)).toBeInTheDocument();
    expect(maya.getByRole("button", { name: /^Accept Maya Patel on Fri, Nov 20 at 10:00\sAM$/ })).toBeInTheDocument();
    // Three weeks out, so no day card has her.
    expect(screen.getAllByText("Maya Patel")).toHaveLength(1);
  });

  it("shows a request this week in its day card too, without the expiry", async () => {
    renderPage();

    expect(within(await card("Requests")).getByText("Chris Alvarez")).toBeInTheDocument();
    const today = await card("Today");
    expect(within(today).getByText("Chris Alvarez")).toBeInTheDocument();
    expect(within(today).queryByText(/^Expires/)).not.toBeInTheDocument();
  });

  it("accepts from Requests, and the row stays to show it accepted", async () => {
    const { user, posted } = renderPage();
    const requests = await card("Requests");

    await user.click(within(requests).getByRole("button", { name: /^Accept Chris Alvarez on Fri, Oct 30/ }));

    await waitFor(() => expect(within(requests).getByText(/your response/)).toHaveTextContent("2 need your response"));
    expect(posted).toHaveLength(1);
    expect(posted[0].get("appointment")).toBe(CHRIS.id);
    const chris = within(within(requests).getAllByRole("listitem")[0]);
    expect(chris.getByText("Chris Alvarez")).toBeInTheDocument();
    expect(chris.getByText("Accepted")).toBeInTheDocument();
    expect(chris.queryByRole("button")).not.toBeInTheDocument();
    expect(chris.queryByText(/^Expires/)).not.toBeInTheDocument();
    expect(within(await card("Today")).getAllByText("Accepted")).toHaveLength(2);
  });

  it("rejects from Requests once confirmed, and the row stays to show it rejected", async () => {
    const { user, posted } = renderPage();
    const requests = await card("Requests");

    await user.click(within(requests).getByRole("button", { name: /^Reject Maya Patel/ }));
    await user.click(
      within(requests).getByRole("button", { name: /^Reject request from Maya Patel on Fri, Nov 20 at 10:00\sAM$/ }),
    );

    await waitFor(() => expect(within(requests).getByText(/your response/)).toHaveTextContent("2 need your response"));
    expect(posted[0].get("status")).toBe("REJECTED");
    const maya = within(within(requests).getAllByRole("listitem")[2]);
    expect(maya.getByText("Maya Patel")).toBeInTheDocument();
    expect(maya.getByText("Rejected")).toBeInTheDocument();
  });

  it("says All answered once every request left was answered from Requests", async () => {
    const { user } = renderPage("/dashboard", { bookingRequests: { ...REQUESTS, requests: [LATER] } });
    const requests = await card("Requests");

    await user.click(within(requests).getByRole("button", { name: /^Accept Maya Patel/ }));

    await waitFor(() => expect(within(requests).getByText("All answered")).toBeInTheDocument());
    expect(within(requests).getByText("Accepted")).toBeInTheDocument();
  });

  it("shows a refused answer on its own Requests row", async () => {
    const { user } = renderPage("/dashboard", { refusal: "This request was already answered" });
    const requests = await card("Requests");

    await user.click(within(requests).getByRole("button", { name: /^Accept Maya Patel/ }));

    const maya = within(requests).getAllByRole("listitem")[2];
    expect(await within(maya).findByRole("alert")).toHaveTextContent("This request was already answered");
    expect(within(requests).getAllByRole("alert")).toHaveLength(1);
  });

  it("links a request past the week to its card", async () => {
    const { user } = renderPage();
    const link = within(await card("Requests")).getByRole("link", {
      name: /^View Maya Patel on Fri, Nov 20 at 10:00\sAM$/,
    });
    expect(link).toHaveAttribute("href", `/dashboard?booking=${LATER.id}&chair=${JOINED.id}`);

    await user.click(link);

    const sheet = within(await opened("Maya Patel"));
    expect(sheet.getByText("Friday, November 20")).toBeInTheDocument();
    expect(sheet.getByText("Request expires")).toBeInTheDocument();
  });

  it("starts Requests over at another shop, without the rows kept here", async () => {
    const { user } = renderPage("/dashboard", { chairs: [JOINED, FADE_LAB] });
    const requests = await card("Requests");
    await user.click(within(requests).getByRole("button", { name: /^Accept Maya Patel/ }));
    await waitFor(() => expect(within(requests).getByText("Accepted")).toBeInTheDocument());

    await user.click(within(screen.getByRole("navigation", { name: "Shops" })).getByRole("link", { name: "Fade Lab" }));

    await waitFor(() =>
      expect(
        within(screen.getByRole("navigation", { name: "Shops" })).getByRole("link", { name: "Fade Lab" }),
      ).toHaveAttribute("aria-current", "true"),
    );
    expect(within(await card("Requests")).queryByText("Maya Patel")).not.toBeInTheDocument();
  });

  it("links each shop for a worker at more than one, and marks the one showing", async () => {
    const { user } = renderPage("/dashboard", { chairs: [JOINED, FADE_LAB, WAITING] });
    const shops = await screen.findByRole("navigation", { name: "Shops" });

    // A request still waiting isn't a shop with a week yet.
    expect(within(shops).getAllByRole("link").map((l) => l.textContent)).toEqual(["Regular Cutz", "Fade Lab"]);
    expect(within(shops).getByRole("link", { name: "Regular Cutz" })).toHaveAttribute("aria-current", "true");

    await user.click(within(shops).getByRole("link", { name: "Fade Lab" }));

    await waitFor(() =>
      expect(within(shops).getByRole("link", { name: "Fade Lab" })).toHaveAttribute("aria-current", "true"),
    );
    const nav = screen.getByRole("navigation", { name: "Primary" });
    expect(within(nav).getByRole("link", { name: "Hours" })).toHaveAttribute(
      "href",
      `/dashboard?edit=schedule&chair=${FADE_LAB.id}`,
    );
  });

  it("shows no shop links for a worker at one shop", async () => {
    renderPage();

    await screen.findByRole("heading", { level: 1, name: "Upcoming appointments" });
    expect(screen.queryByRole("navigation", { name: "Shops" })).not.toBeInTheDocument();
  });

  it("keeps the shop showing when a dialog closes", async () => {
    const { user } = renderPage(`/dashboard?chair=${FADE_LAB.id}&edit=profile`, { chairs: [JOINED, FADE_LAB] });
    const profile = await opened("Your profile");

    await user.click(within(profile).getByRole("button", { name: "Cancel" }));

    await waitFor(() => expect(profile).not.toBeInTheDocument());
    const shops = screen.getByRole("navigation", { name: "Shops" });
    expect(within(shops).getByRole("link", { name: "Fade Lab" })).toHaveAttribute("aria-current", "true");
  });

  it("pages forward from this week, with no week before it", async () => {
    renderPage();

    const weeks = within(await screen.findByRole("navigation", { name: "Weeks" }));
    expect(weeks.getByText("This week")).toBeInTheDocument();
    expect(weeks.getByText("Oct 30 – Nov 5")).toBeInTheDocument();
    expect(weeks.getByRole("link", { name: "Previous week" })).toHaveAttribute("aria-disabled", "true");
    expect(weeks.getByRole("link", { name: "Next week" })).toHaveAttribute(
      "href",
      `/dashboard?chair=${JOINED.id}&week=1`,
    );
  });

  it("goes a week on, then back to this week", async () => {
    const { user } = renderPage();

    await user.click(await screen.findByRole("link", { name: "Next week" }));
    const weeks = within(screen.getByRole("navigation", { name: "Weeks" }));
    expect(await weeks.findByText("Next week")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 2, name: /^Today/ })).not.toBeInTheDocument();

    await user.click(weeks.getByRole("link", { name: "Previous week" }));
    expect(await weeks.findByText("This week")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: /^Today/ })).toBeInTheDocument();
  });

  it("shows a later week without Today, Tomorrow, or the requests", async () => {
    renderPage("/dashboard?week=2");

    const weeks = within(await screen.findByRole("navigation", { name: "Weeks" }));
    expect(weeks.getByText("In 2 weeks")).toBeInTheDocument();
    expect(weeks.getByRole("link", { name: "Previous week" })).toHaveAttribute(
      "href",
      `/dashboard?chair=${JOINED.id}&week=1`,
    );
    const headings = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(headings).not.toContain("Requests");
    expect(headings.slice(0, 2)).toEqual(["Friday October 30", "Saturday October 31"]);
  });

  it("stops at the last week the API serves", async () => {
    renderPage(`/dashboard?week=${LAST_WEEK}`);

    const weeks = within(await screen.findByRole("navigation", { name: "Weeks" }));
    expect(weeks.getByRole("link", { name: "Next week" })).toHaveAttribute("aria-disabled", "true");
  });

  it("keeps the week showing through a booking's card", async () => {
    const { user } = renderPage("/dashboard?week=2");

    const row = await screen.findByRole("link", { name: /^View Daniel Kim at 9:00\sAM$/ });
    expect(row).toHaveAttribute("href", `/dashboard?booking=${DANIEL.id}&chair=${JOINED.id}&week=2`);
    await user.click(row);
    const card = await opened("Daniel Kim");
    await user.click(within(card).getByRole("button", { name: "Done" }));

    await waitFor(() => expect(card).not.toBeInTheDocument());
    expect(within(screen.getByRole("navigation", { name: "Weeks" })).getByText("In 2 weeks")).toBeInTheDocument();
  });

  it("keeps the week showing in the header's links and the inbox", async () => {
    renderPage(`/dashboard?chair=${JOINED.id}&week=2`);

    expect(await screen.findByRole("link", { name: "Inbox" })).toHaveAttribute(
      "href",
      `/dashboard?inbox&chair=${JOINED.id}&week=2`,
    );
    const hours = screen.getAllByRole("link", { name: "Hours" })[0];
    expect(hours).toHaveAttribute("href", `/dashboard?edit=schedule&chair=${JOINED.id}&week=2`);
  });

  it("tells a worker still waiting on their shop", async () => {
    renderPage("/dashboard", { chairs: [WAITING] });

    expect(await screen.findByText("We're waiting for Krusty Fadez to approve you.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 2, name: /^Today/ })).not.toBeInTheDocument();
  });

  it("uses the worker header, whose wordmark stays on the dashboard", async () => {
    renderPage();

    expect(await screen.findByRole("link", { name: /dashboard/ })).toHaveAttribute("href", "/dashboard");
  });

  it("opens no dialog without ?edit=", async () => {
    renderPage();

    await screen.findByRole("heading", { level: 1, name: "Upcoming appointments" });
    expect(screen.queryByRole("dialog", { name: /^Your/ })).not.toBeInTheDocument();
  });

  it("opens Hours from the header, with Cancel and Save and none of the wizard", async () => {
    const { user } = renderPage();
    const nav = await screen.findByRole("navigation", { name: "Primary" });

    await user.click(within(nav).getByRole("link", { name: "Hours" }));

    const hours = await opened("Your hours");
    expect(within(hours).getByText("Your hours at Regular Cutz. Times are the shop's local time.")).toBeInTheDocument();
    expect(within(hours).getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    expect(within(hours).getByRole("button", { name: "Save" })).toBeInTheDocument();
    expect(within(hours).queryByText("Next")).not.toBeInTheDocument();
    expect(within(hours).queryByText("Previous")).not.toBeInTheDocument();
    expect(within(hours).queryByRole("list", { name: "Setup progress" })).not.toBeInTheDocument();
    // One shop, so there is nothing to switch between.
    expect(within(hours).queryByRole("navigation", { name: "Shops" })).not.toBeInTheDocument();
  });

  it("opens the profile, starting from what's saved", async () => {
    renderPage("/dashboard?edit=profile");

    const profile = await opened("Your profile");
    expect(within(profile).getByRole("textbox", { name: "Your link" })).toHaveValue("ada-cuts");
    expect(within(profile).getByRole("switch", { name: "Accept bookings automatically" })).not.toBeChecked();
  });

  it("posts the auto-accept switch with the profile on Save", async () => {
    const { user, posted } = renderPage("/dashboard?edit=profile");
    const profile = await opened("Your profile");

    await user.click(within(profile).getByRole("switch", { name: "Accept bookings automatically" }));
    await user.click(within(profile).getByRole("button", { name: "Save" }));

    await waitFor(() => expect(posted).toHaveLength(1));
    expect(posted[0].getAll("auto_accept")).toEqual(["false", "true"]);
  });

  it("opens the services, listing what's saved", async () => {
    renderPage("/dashboard?edit=services");

    const services = await opened("Your services");
    expect(within(services).getByRole("button", { name: "Edit Skin fade" })).toBeInTheDocument();
  });

  it("saves an edited service from the dialog, then closes", async () => {
    const { user, posted } = renderPage("/dashboard?edit=services");
    const services = await opened("Your services");
    await user.click(within(services).getByRole("button", { name: "Edit Skin fade" }));
    const name = within(services).getByRole("textbox", { name: "Name" });
    await user.clear(name);
    await user.type(name, "Zero fade");
    await user.click(within(services).getByRole("button", { name: "Save" }));

    await waitFor(() => expect(services).not.toBeInTheDocument());
    expect(posted).toHaveLength(1);
    expect(posted[0].get("intent")).toBe("worker-services");
    expect(posted[0].get(`id-${SKIN_FADE.id}`)).toBe(SKIN_FADE.id);
    expect(posted[0].get(`title-${SKIN_FADE.id}`)).toBe("Zero fade");
  });

  it("saves a deleted service by leaving it out of the post", async () => {
    const { user, posted } = renderPage("/dashboard?edit=services", { services: [SKIN_FADE, BEARD_TRIM] });
    const services = await opened("Your services");
    await user.click(within(services).getByRole("button", { name: "Delete Beard trim" }));
    await user.click(within(services).getByRole("button", { name: "Save" }));

    await waitFor(() => expect(services).not.toBeInTheDocument());
    expect(posted[0].getAll("service")).toEqual([SKIN_FADE.id]);
  });

  it("won't save with every service deleted", async () => {
    const { user, posted } = renderPage("/dashboard?edit=services");
    const services = await opened("Your services");
    await user.click(within(services).getByRole("button", { name: "Delete Skin fade" }));
    await user.click(within(services).getByRole("button", { name: "Save" }));

    expect(within(services).getByRole("textbox", { name: "Name" })).toHaveAccessibleDescription("Enter a name");
    expect(posted).toHaveLength(0);
    expect(services).toBeInTheDocument();
  });

  it.each([
    {
      change: "edited",
      menu: [{ ...SKIN_FADE, title: "Zero fade", price_cents: 9900, duration_min: 90 }],
    },
    { change: "deleted", menu: [BEARD_TRIM] },
  ])("keeps what a booking was quoted once its service is $change", async ({ menu }) => {
    renderPage("/dashboard?edit=services", { services: menu });
    await opened("Your services");

    const daniel = within(screen.getByText("Daniel Kim").closest("li")!);
    expect(daniel.getByText("Skin fade")).toBeInTheDocument();
    expect(daniel.getByText("$35.00")).toBeInTheDocument();
    expect(daniel.getByText("45 min")).toBeInTheDocument();
  });

  it("posts the open form on Save, named by its intent, then closes", async () => {
    const { user, posted } = renderPage("/dashboard?edit=schedule");
    const hours = await opened("Your hours");

    await user.click(within(hours).getByRole("button", { name: "Save" }));

    await waitFor(() => expect(hours).not.toBeInTheDocument());
    expect(posted).toHaveLength(1);
    expect(posted[0].get("intent")).toBe("worker-hours");
    expect(posted[0].get("chair")).toBe(JOINED.id);
  });

  it("shows a refused save inside the dialog, which stays open", async () => {
    const { user } = renderPage("/dashboard?edit=profile", { refusal: "That link is taken, try another" });
    const profile = await opened("Your profile");

    await user.click(within(profile).getByRole("button", { name: "Save" }));

    expect(await within(profile).findByRole("alert")).toHaveTextContent("That link is taken, try another");
    expect(profile).toHaveAttribute("open");
  });

  it("closes on Cancel", async () => {
    const { user } = renderPage("/dashboard?edit=schedule");
    const hours = await opened("Your hours");

    await user.click(within(hours).getByRole("button", { name: "Cancel" }));

    await waitFor(() => expect(hours).not.toBeInTheDocument());
  });

  it("closes on Escape", async () => {
    renderPage("/dashboard?edit=schedule");
    const hours = await opened("Your hours");

    // jsdom doesn't turn Escape into the cancel event a browser fires at the dialog.
    fireEvent(hours, new Event("cancel", { cancelable: true }));

    await waitFor(() => expect(hours).not.toBeInTheDocument());
  });

  it("closes on a tap on the scrim, but not on one inside the sheet", async () => {
    const { user } = renderPage("/dashboard?edit=schedule");
    const hours = await opened("Your hours");

    await user.click(within(hours).getByRole("heading", { name: "Your hours" }));
    expect(hours).toHaveAttribute("open");

    await user.click(hours);

    await waitFor(() => expect(hours).not.toBeInTheDocument());
  });

  it("closes when the handle is pulled down far enough, and springs back when it isn't", async () => {
    renderPage("/dashboard?edit=schedule");
    const hours = await opened("Your hours");
    // The grab handle sits just above the title, hidden from assistive tech.
    const handle = within(hours).getByRole("heading", { name: "Your hours" }).previousElementSibling!;
    const pull = (to: number) => {
      fireEvent.pointerDown(handle, { pointerId: 1, clientY: 100 });
      fireEvent.pointerMove(handle, { pointerId: 1, clientY: to });
      fireEvent.pointerUp(handle, { pointerId: 1, clientY: to });
    };

    pull(150);
    expect(hours).toHaveAttribute("open");
    expect((handle.parentElement as HTMLElement).style.transform).toBe("");

    pull(300);

    await waitFor(() => expect(hours).not.toBeInTheDocument());
  });

  it("switches the hours between shops for a worker at more than one", async () => {
    const { user } = renderPage("/dashboard?edit=schedule", { chairs: [JOINED, WAITING] });
    const hours = await opened("Your hours");
    const shops = within(hours).getByRole("navigation", { name: "Shops" });
    expect(within(shops).getByRole("link", { name: "Regular Cutz" })).toHaveAttribute("aria-current", "true");

    await user.click(within(shops).getByRole("link", { name: "Krusty Fadez" }));

    expect(
      await within(hours).findByText("Your hours at Krusty Fadez. Times are the shop's local time."),
    ).toBeInTheDocument();
    expect(within(shops).getByRole("link", { name: "Krusty Fadez" })).toHaveAttribute("aria-current", "true");
  });

  const NOTHING_OFF: MyTimeOff = { ...TIME_OFF, stretches: [], conflicts: [] };

  it("opens time off from the header, listing what's coming up", async () => {
    const { user } = renderPage();
    const nav = await screen.findByRole("navigation", { name: "Primary" });

    await user.click(within(nav).getByRole("link", { name: "Time off" }));

    const away = await opened("Your time off");
    expect(within(away).getByText("Mon, Nov 2 – Tue, Nov 3")).toBeInTheDocument();
    expect(within(away).getByText("2 days · 1 booking in it")).toBeInTheDocument();
    expect(within(away).getByRole("button", { name: "Edit Mon, Nov 2 – Tue, Nov 3" })).toBeInTheDocument();
    expect(within(away).getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    expect(within(away).getByRole("button", { name: "Save" })).toBeInTheDocument();
  });

  it("starts on a blank row when no time off is coming up, ending no earlier than today", async () => {
    renderPage("/dashboard?edit=time-off", { timeOff: NOTHING_OFF });

    const away = await opened("Your time off");
    expect(within(away).getByLabelText("First day off")).toHaveValue("");
    expect(within(away).getByLabelText("Last day off")).toHaveAttribute("min", "2026-10-30");
  });

  it("checks the days on Save, and posts nothing until they make sense", async () => {
    const { user, posted } = renderPage("/dashboard?edit=time-off", { timeOff: NOTHING_OFF });
    const away = await opened("Your time off");
    const first = within(away).getByLabelText("First day off");
    const last = within(away).getByLabelText("Last day off");
    const save = within(away).getByRole("button", { name: "Save" });

    fireEvent.change(first, { target: { value: "2026-11-06" } });
    await user.click(save);
    expect(within(away).getByText("Enter your last day off")).toBeInTheDocument();
    await waitFor(() => expect(last).toHaveFocus());

    fireEvent.change(last, { target: { value: "2026-11-05" } });
    await user.click(save);
    expect(within(away).getByText("End on or after the first day")).toBeInTheDocument();

    fireEvent.change(first, { target: { value: "2026-10-20" } });
    fireEvent.change(last, { target: { value: "2026-10-29" } });
    await user.click(save);
    expect(within(away).getByText("End today or later")).toBeInTheDocument();
    expect(posted).toHaveLength(0);
  });

  it("adds a stretch, then posts every one on Save, named by its intent, and closes", async () => {
    const { user, posted } = renderPage("/dashboard?edit=time-off");
    const away = await opened("Your time off");

    await user.click(within(away).getByRole("button", { name: "Add time off" }));
    const [, first] = within(away).getAllByLabelText("First day off");
    const [, last] = within(away).getAllByLabelText("Last day off");
    await waitFor(() => expect(first).toHaveFocus());
    fireEvent.change(first, { target: { value: "2026-11-06" } });
    fireEvent.change(last, { target: { value: "2026-11-06" } });
    await user.click(within(away).getByRole("button", { name: "Save" }));

    await waitFor(() => expect(away).not.toBeInTheDocument());
    expect(posted).toHaveLength(1);
    expect(posted[0].get("intent")).toBe("worker-time-off");
    expect(posted[0].get("chair")).toBe(JOINED.id);
    expect(posted[0].getAll("stretch")).toEqual([AWAY.id, "new-1"]);
    expect([posted[0].get(`first-${AWAY.id}`), posted[0].get(`last-${AWAY.id}`)]).toEqual([
      "2026-11-02",
      "2026-11-03",
    ]);
    expect([posted[0].get("first-new-1"), posted[0].get("last-new-1")]).toEqual(["2026-11-06", "2026-11-06"]);
  });

  it("edits a stretch in place, and drops its count of bookings once its days change", async () => {
    const { user } = renderPage("/dashboard?edit=time-off");
    const away = await opened("Your time off");

    await user.click(within(away).getByRole("button", { name: "Edit Mon, Nov 2 – Tue, Nov 3" }));
    await waitFor(() => expect(within(away).getByLabelText("First day off")).toHaveFocus());
    fireEvent.change(within(away).getByLabelText("Last day off"), { target: { value: "2026-11-04" } });
    await user.click(within(away).getByRole("button", { name: "Add time off" }));

    expect(within(away).getByText("Mon, Nov 2 – Wed, Nov 4")).toBeInTheDocument();
    expect(within(away).getByText("3 days")).toBeInTheDocument();
  });

  it("deletes a stretch, leaving a blank row that Save posts as nothing", async () => {
    const { user, posted } = renderPage("/dashboard?edit=time-off");
    const away = await opened("Your time off");

    await user.click(within(away).getByRole("button", { name: "Delete Mon, Nov 2 – Tue, Nov 3" }));

    expect(within(away).queryByText("Mon, Nov 2 – Tue, Nov 3")).not.toBeInTheDocument();
    await waitFor(() => expect(within(away).getByLabelText("First day off")).toHaveFocus());
    await user.click(within(away).getByRole("button", { name: "Save" }));

    await waitFor(() => expect(away).not.toBeInTheDocument());
    expect(posted[0].getAll("stretch")).toEqual(["new-1"]);
    expect(posted[0].get("first-new-1")).toBe("");
  });

  it("lists the bookings saved time off falls on, on their shop's clock, until Done", async () => {
    const { user } = renderPage("/dashboard?edit=time-off", { conflicts: [ETHAN_AWAY] });
    const away = await opened("Your time off");

    await user.click(within(away).getByRole("button", { name: "Save" }));

    expect(await within(away).findByRole("alert")).toHaveTextContent(
      "Your time off is saved. This booking falls in it:",
    );
    expect(within(away).getByText(/^Mon, Nov 2 · 9:30\sAM$/)).toBeInTheDocument();
    expect(within(away).getByText("Ethan Brooks · Buzz cut")).toBeInTheDocument();
    expect(within(away).getByText("Pending")).toBeInTheDocument();
    expect(within(away).queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
    const done = within(away).getByRole("button", { name: "Done" });
    await waitFor(() => expect(done).toHaveFocus());

    await user.click(done);

    await waitFor(() => expect(away).not.toBeInTheDocument());
  });

  it("names the shop of a booking at another of the worker's shops", async () => {
    const elsewhere = { ...ETHAN_AWAY, shop: { slug: "fade-lab", name: "Fade Lab", timezone: "America/New_York" } };
    const { user } = renderPage("/dashboard?edit=time-off", { chairs: [JOINED, FADE_LAB], conflicts: [elsewhere] });
    const away = await opened("Your time off");

    await user.click(within(away).getByRole("button", { name: "Save" }));

    // 17:30 UTC is 12:30 in the afternoon in New York.
    expect(await within(away).findByText(/^Mon, Nov 2 · 12:30\sPM$/)).toBeInTheDocument();
    expect(within(away).getByText("Ethan Brooks · Buzz cut · Fade Lab")).toBeInTheDocument();
  });
});
