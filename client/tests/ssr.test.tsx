// @vitest-environment node
import { renderToString } from "react-dom/server";
import { createRoutesStub } from "react-router";
import { describe, expect, it } from "vitest";
import Home from "~/routes/home";
import WaitListRoute from "~/routes/waitlist";
import LogInRoute from "~/routes/login";
import SignUpRoute from "~/routes/signup";
import { Search } from "~/pages/Search";
import { Onboarding } from "~/pages/Onboarding";
import { Dashboard } from "~/pages/Dashboard";
import { ErrorPage } from "~/pages/ErrorPage";

// Every first visit is server-rendered, so a page that reads window or
// document during render breaks here even though `npm run build` passes.
describe("server rendering", () => {
  it("renders the landing page without a browser", () => {
    const Stub = createRoutesStub([{ path: "/", Component: Home }]);
    const html = renderToString(<Stub initialEntries={["/"]} />);

    expect(html).toContain("<main");
    expect(html).toContain("<h1");
  });

  // NOTE: change when removing waitlist
  it("renders the waitlist page without a browser", () => {
    const Stub = createRoutesStub([{ path: "/waitlist", Component: WaitListRoute }]);
    const html = renderToString(<Stub initialEntries={["/waitlist"]} />);

    expect(html).toContain("<main");
    expect(html).toContain("<h1");
  });

  // The page itself, since a loader would not run inside renderToString.
  it("renders the search page and its cards without a browser", () => {
    const shop = {
      kind: "shop" as const,
      slug: "regular-cutz",
      name: "Regular Cutz",
      address: "1 Park Avenue",
      city: "Twin Peaks",
      state: "CA",
      zip: "91302",
      images: ["https://images.example.test/front.jpg"],
    };
    const worker = {
      kind: "worker" as const,
      slug: "benson-dunwoody",
      first_name: "Benson",
      last_name: "Dunwoody",
      image: null,
      shops: [{ slug: shop.slug, name: shop.name, city: shop.city, state: shop.state }],
    };
    const Stub = createRoutesStub([
      {
        path: "/search",
        Component: () => (
          <Search by="location" q="" results={[shop, worker]} error={null} busy={false} onSearch={() => {}} />
        ),
      },
    ]);
    const html = renderToString(<Stub initialEntries={["/search"]} />);

    expect(html).toContain("<main");
    expect(html).toContain("Find your next appointment");
    expect(html).toContain("Regular Cutz");
    expect(html).toContain("Benson");
  });

  it("renders the login page without a browser", () => {
    const Stub = createRoutesStub([{ path: "/login", Component: LogInRoute }]);
    const html = renderToString(<Stub initialEntries={["/login"]} />);

    expect(html).toContain("<main");
    expect(html).toContain("<h1");
  });

  it("renders the error page without a browser", () => {
    const Stub = createRoutesStub([
      { path: "/", Component: () => <ErrorPage title="Page not found" details="Check the link." /> },
    ]);
    const html = renderToString(<Stub initialEntries={["/"]} />);

    expect(html).toContain("<main");
    expect(html).toContain("<h1");
  });

  it("renders the sign-up page without a browser", () => {
    const Stub = createRoutesStub([{ path: "/signup", Component: SignUpRoute }]);
    const html = renderToString(<Stub initialEntries={["/signup"]} />);

    expect(html).toContain("<main");
    expect(html).toContain("<h1");
  });

  // The page itself, since a loader would not run inside renderToString.
  const profile = {
    slug: "ada-lovelace",
    first_name: "Ada",
    last_name: "Lovelace",
    bio: "",
    public_email: null,
    public_phone: null,
  };

  it("renders the onboarding page without a browser", () => {
    const Stub = createRoutesStub([
      {
        path: "/onboarding",
        Component: () => (
          <Onboarding
            step="profile"
            profile={profile}
            chairs={[]}
            chair={null}
            services={[]}
            live={false}
            error={null}
          />
        ),
      },
    ]);
    const html = renderToString(<Stub initialEntries={["/onboarding"]} />);

    expect(html).toContain("<main");
    expect(html).toContain("<h1");
  });

  it("renders the new shop form without a browser", () => {
    const Stub = createRoutesStub([
      {
        path: "/onboarding",
        Component: () => (
          <Onboarding
            step="shop"
            profile={profile}
            chairs={[]}
            chair={null}
            services={[]}
            live={false}
            error={null}
          />
        ),
      },
    ]);
    const html = renderToString(<Stub initialEntries={["/onboarding?shop=new"]} />);

    expect(html).toContain('name="timezone"');
    expect(html).toContain('name="hours-sun-open"');
  });

  // The booking link's origin comes from the browser, so the server renders the link without it.
  it("renders the done screen without a browser", () => {
    const chair = {
      id: "0000000c-0000-4000-8000-000000000001",
      shop: { slug: "krusty-fadez", name: "Krusty Fadez" },
      is_active: true,
      declined_at: null,
      schedule_days: [],
    };
    const Stub = createRoutesStub([
      {
        path: "/onboarding",
        Component: () => (
          <Onboarding
            step="live"
            profile={profile}
            chairs={[chair]}
            chair={chair}
            services={[]}
            live
            error={null}
          />
        ),
      },
    ]);
    const html = renderToString(<Stub initialEntries={["/onboarding"]} />);

    expect(html).toContain("/view-services/ada-lovelace");
  });

  const chair = {
    id: "0000000c-0000-4000-8000-000000000001",
    shop: { slug: "krusty-fadez", name: "Krusty Fadez" },
    is_active: true,
    declined_at: null,
    schedule_days: [],
  };

  it("renders the dashboard with an edit dialog open without a browser", () => {
    const Stub = createRoutesStub([
      {
        path: "/dashboard",
        Component: () => (
          <Dashboard
            chairs={[chair]}
            chair={chair}
            week={null}
            page={0}
            bookingRequests={null}
            requests={[]}
            inbox={false}
            booking={null}
            editing={{ edit: "schedule", chairs: [chair], chair }}
            error={null}
            conflicts={null}
          />
        ),
      },
    ]);
    const html = renderToString(<Stub initialEntries={["/dashboard?edit=schedule"]} />);

    expect(html).toContain("<dialog");
    expect(html).toContain('form="worker-hours"');
  });

  const week = {
    timezone: "Pacific/Kwajalein",
    days: [
      {
        day: "2026-10-31",
        day_off: false,
        appointments: [
          {
            id: "00000007-0000-4000-8000-000000000001",
            // 9:00 on Saturday morning in Kwajalein, still Friday in UTC.
            starts_at: "2026-10-30T21:00:00Z",
            ends_at: "2026-10-30T21:45:00Z",
            duration_min: 45,
            buffer_after_min: 10,
            client_name: "Pearl Krabs",
            client_phone: "+16925552001",
            client_email: null,
            client_notes: "Fade on the sides",
            service_title: "The Bubble Fade",
            price_cents: 2500,
            status: "PENDING" as const,
            hold_expires_at: "2026-10-31T09:00:00Z",
            created_at: "2026-10-29T21:00:00Z",
          },
        ],
      },
    ],
  };

  it("renders the week on the shop's clock without a browser", () => {
    const Stub = createRoutesStub([
      {
        path: "/dashboard",
        Component: () => (
          <Dashboard
            chairs={[chair]}
            chair={chair}
            week={week}
            page={0}
            bookingRequests={null}
            requests={[]}
            inbox={false}
            booking={null}
            editing={null}
            error={null}
            conflicts={null}
          />
        ),
      },
    ]);
    const html = renderToString(<Stub initialEntries={["/dashboard"]} />);

    expect(html).toContain("Saturday, October 31");
    expect(html).toMatch(/>9:00\sAM</);
    expect(html).toContain("Pearl Krabs");
  });

  it("renders a later week and its pager without a browser", () => {
    const Stub = createRoutesStub([
      {
        path: "/dashboard",
        Component: () => (
          <Dashboard
            chairs={[chair]}
            chair={chair}
            week={week}
            page={2}
            bookingRequests={null}
            requests={[]}
            inbox={false}
            booking={null}
            editing={null}
            error={null}
            conflicts={null}
          />
        ),
      },
    ]);
    const html = renderToString(<Stub initialEntries={["/dashboard?week=2"]} />);

    expect(html).toContain("In 2 weeks");
    expect(html).toContain(`href="/dashboard?chair=${chair.id}&amp;week=1"`);
    expect(html).toContain("Pearl Krabs");
  });

  it("renders a booking's card on the shop's clock without a browser", () => {
    const [pearl] = week.days[0].appointments;
    const Stub = createRoutesStub([
      {
        path: "/dashboard",
        Component: () => (
          <Dashboard
            chairs={[chair]}
            chair={chair}
            week={week}
            page={0}
            bookingRequests={null}
            requests={[]}
            inbox={false}
            booking={pearl.id}
            editing={null}
            error={null}
            conflicts={null}
          />
        ),
      },
    ]);
    const html = renderToString(<Stub initialEntries={[`/dashboard?booking=${pearl.id}`]} />);

    expect(html).toContain("<dialog");
    expect(html).toContain('href="tel:+16925552001"');
    expect(html).toContain("Fade on the sides");
    expect(html).toMatch(/9:00\sAM – 9:45\sAM/);
  });

  it("renders the requests on the shop's clock without a browser", () => {
    const Stub = createRoutesStub([
      {
        path: "/dashboard",
        Component: () => (
          <Dashboard
            chairs={[chair]}
            chair={chair}
            week={week}
            page={0}
            bookingRequests={{ timezone: week.timezone, requests: week.days[0].appointments }}
            requests={[]}
            inbox={false}
            booking={null}
            editing={null}
            error={null}
            conflicts={null}
          />
        ),
      },
    ]);
    const html = renderToString(<Stub initialEntries={["/dashboard"]} />);

    expect(html).toContain(">Requests</h2>");
    expect(html).toContain(">Sat, Oct 31<");
    // The hold runs out at 09:00 UTC, which is already evening in Kwajalein.
    expect(html).toMatch(/>Expires Oct 31, 9:00\sPM</);
  });

  const timeOff = {
    timezone: "Pacific/Kwajalein",
    today: "2026-10-31",
    stretches: [
      { id: "00000009-0000-4000-8000-000000000001", first_day: "2026-11-02", last_day: "2026-11-03", bookings: 1 },
    ],
    conflicts: [
      {
        id: "00000007-0000-4000-8000-000000000001",
        // 9:00 on Monday morning in Kwajalein, still Sunday in UTC.
        starts_at: "2026-11-01T21:00:00Z",
        duration_min: 45,
        client_name: "Pearl Krabs",
        service_title: "The Bubble Fade",
        status: "PENDING" as const,
        shop: { slug: "krusty-fadez", name: "Krusty Fadez", timezone: "Pacific/Kwajalein" },
      },
    ],
  };

  it("renders the dashboard with time off open without a browser", () => {
    const Stub = createRoutesStub([
      {
        path: "/dashboard",
        Component: () => (
          <Dashboard
            chairs={[chair]}
            chair={chair}
            week={null}
            page={0}
            bookingRequests={null}
            requests={[]}
            inbox={false}
            booking={null}
            editing={{ edit: "time-off", chair, timeOff }}
            error={null}
            conflicts={null}
          />
        ),
      },
    ]);
    const html = renderToString(<Stub initialEntries={["/dashboard?edit=time-off"]} />);

    expect(html).toContain('form="worker-time-off"');
    expect(html).toContain("Mon, Nov 2 – Tue, Nov 3");
  });

  it("renders the bookings saved time off falls on, on the shop's clock, without a browser", () => {
    const Stub = createRoutesStub([
      {
        path: "/dashboard",
        Component: () => (
          <Dashboard
            chairs={[chair]}
            chair={chair}
            week={null}
            page={0}
            bookingRequests={null}
            requests={[]}
            inbox={false}
            booking={null}
            editing={{ edit: "time-off", chair, timeOff }}
            error={null}
            conflicts={timeOff.conflicts}
          />
        ),
      },
    ]);
    const html = renderToString(<Stub initialEntries={["/dashboard?edit=time-off"]} />);

    expect(html).toContain("Mon, Nov 2");
    expect(html).toMatch(/9:00\sAM/);
    expect(html).toContain(">Done<");
    expect(html).not.toContain('form="worker-time-off"');
  });

  const squidward = {
    id: "0000000c-0000-4000-8000-000000000004",
    requested_at: "2026-10-29T18:00:00Z",
    shop: { slug: "krusty-fadez", name: "Krusty Fadez" },
    worker: {
      first_name: "Squidward",
      last_name: "Tentacles",
      bio: "Clarinet player, reluctant barber.",
      public_email: "squidward@example.com",
      public_phone: "+16925559003",
    },
  };

  it.each([
    { what: "a request", requests: [squidward], shows: ["Squidward Tentacles", 'href="tel:+16925559003"'] },
    { what: "nothing", requests: [], shows: ["Nothing waiting"] },
  ])("renders the inbox open on $what without a browser", ({ requests, shows }) => {
    const Stub = createRoutesStub([
      {
        path: "/dashboard",
        Component: () => (
          <Dashboard
            chairs={[chair]}
            chair={chair}
            week={null}
            page={0}
            bookingRequests={null}
            requests={requests}
            inbox
            booking={null}
            editing={null}
            error={null}
            conflicts={null}
          />
        ),
      },
    ]);
    const html = renderToString(<Stub initialEntries={["/dashboard?inbox"]} />);

    expect(html).toContain("<dialog");
    for (const text of shows) expect(html).toContain(text);
  });
});
