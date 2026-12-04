import {
  Container,
  Cta,
  Reveal,
  IconCalendarOff,
  IconLash,
  IconPolish,
  IconScissors,
  IconShieldCheck,
  IconTimer,
  IconWaves,
} from "../widgets/kit";
import { SiteHeader } from "../widgets/siteHeader";
import { CompanyFooter } from "../widgets/companyFooter";

/*
Uses `Hero()` to build the top part of the landing page, this is what the users 
first see. 
NOTE: Refine this later
*/
const HERO = {
  eyebrow: "For barbers, stylists, and artists who rent their chair",
  headline: "Stop booking clients in your DMs.",
  body: "Share one link. Clients request a time that's actually open, the request lands on your week, and nobody can double-book your chair.",
  primaryCta: { label: "Create my booking link", href: "/signup" },
  secondaryCta: { label: "See how it works", href: "#features" },
  footnote: "Clients pick a day and a time, then leave their name and number. No app or account needed.",
};

// TODO: this will be replaced by a screen shot of the working product 
const HERO_WIDGET_DAY = [
  {
    time: "9:00 AM",
    service: "Skin fade",
    price: "$35",
    status: "Accepted",
    chip: "text-status-accepted bg-status-accepted-tint",
  },
  {
    time: "10:30 AM",
    service: "Beard trim + line up",
    price: "$25",
    status: "Pending",
    chip: "text-status-pending bg-status-pending-tint",
  },
  {
    time: "12:00 PM",
    service: "Taper + beard trim",
    price: "$45",
    status: "Accepted",
    chip: "text-status-accepted bg-status-accepted-tint",
  },
];

export function Hero() {
  return (
    <section id="top" className="py-16 md:py-24 lg:py-32">
      <Container>
        <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
          <div>
            <p className="text-eyebrow uppercase text-ink-muted">
              {HERO.eyebrow}
            </p>
            <h1 className="mt-3 font-display text-display-1 text-ink">
              {HERO.headline}
            </h1>
            <p className="mt-6 max-w-xl text-body-md text-ink-secondary">
              {HERO.body}
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Cta href={HERO.primaryCta.href}>{HERO.primaryCta.label}</Cta>
              <Cta href={HERO.secondaryCta.href} variant="secondary">
                {HERO.secondaryCta.label}
              </Cta>
            </div>
            <p className="mt-6 text-caption text-ink-muted">{HERO.footnote}</p>
          </div>

          {/* TODO: this will be replaced by a screen shot of the working product  */}
          <div className="rounded-xl bg-surface p-6 shadow-soft">
            <div className="flex items-baseline justify-between">
              <p className="text-heading-3 text-ink">Tuesday</p>
              <p className="text-caption text-ink-muted">March 4</p>
            </div>

            <ul className="mt-4 flex flex-col gap-2">
              {HERO_WIDGET_DAY.map((slot) => (
                <li
                  key={slot.time}
                  className="rounded-lg border border-hairline p-3"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-body-sm text-ink-muted">
                      {slot.time}
                    </span>
                    <span
                      className={`rounded-sm px-2 py-1 text-eyebrow ${slot.chip}`}
                    >
                      {slot.status}
                    </span>
                  </div>
                  <div className="mt-1 flex items-baseline justify-between gap-3">
                    <span className="text-title text-ink">{slot.service}</span>
                    <span className="text-body-sm text-ink-secondary">
                      {slot.price}
                    </span>
                  </div>
                </li>
              ))}
            </ul>

            <p className="mt-4 text-caption text-ink-muted">
              Buffers are already blocked out. Nobody can book into them.
            </p>
          </div>
        </div>
      </Container>
    </section>
  );
}

/*
Builds a vertical stack of possible positions/roles the `Worker` is
*/
const VERTICALS_HEADING = "Same setup, whatever's behind your chair.";
const VERTICALS_BODY =
  "Clippers, color, polish, or lashes — you're still one person with a link, a calendar, and a chair to fill.";

const VERTICALS = [
  { label: "Barbering", Icon: IconScissors },
  { label: "Hair & color", Icon: IconWaves },
  { label: "Nails", Icon: IconPolish },
  { label: "Lashes & brows", Icon: IconLash },
];

const ACCENT_TILES = [
  "bg-accent-indigo-tint text-accent-indigo",
  "bg-accent-magenta-tint text-accent-magenta",
  "bg-accent-amber-tint text-accent-amber",
  "bg-accent-jade-tint text-accent-jade",
];

export function Verticals() {
  return (
    <section id="verticals" className="py-16 md:py-24 lg:py-32">
      <Container>
        <div className="max-w-2xl">
          <h2 className="text-heading-2 text-ink">{VERTICALS_HEADING}</h2>
          <p className="mt-3 text-body-md text-ink-muted">{VERTICALS_BODY}</p>
        </div>

        <Reveal
          stagger
          className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-4"
        >
          {VERTICALS.map(({ label, Icon }, index) => (
            <div
              key={label}
              className="flex flex-col items-start gap-3 rounded-lg border border-hairline bg-surface p-6"
            >
              <span
                className={`grid size-12 place-items-center rounded-lg ${
                  ACCENT_TILES[index % ACCENT_TILES.length]
                }`}
              >
                <Icon />
              </span>
              <span className="text-body-sm text-ink">{label}</span>
            </div>
          ))}
        </Reveal>
      </Container>
    </section>
  );
}


/*
How it works: the three steps from signing up to taking bookings, so a new
visitor can see how they'd get started. Text only; real screenshots can come
back here later.
*/
const HOW_IT_WORKS_HEADING = "How it works";

const STEPS = [
  {
    title: "Set up",
    body: "Sign up, then join the shop you work at or create your own. Add your hours for each day, with a break if you take one, and the services you offer with their length and price.",
  },
  {
    title: "Share your link",
    body: "You get your own booking page with your services, prices and bio. Put the link in your bio, and clients pick from the times you're free. They only ever see real openings, and they don't need an account.",
  },
  {
    title: "Answer requests",
    body: "New requests show up on your dashboard marked as pending, with the client's name, service and price. Accept or reject them, and your week fills in with the bookings you've accepted.",
  },
];

export function HowItWorks() {
  return (
    <section id="features" className="py-16 md:py-24 lg:py-32">
      <Container>
        <h2 className="max-w-2xl font-display text-heading-1 text-ink">
          {HOW_IT_WORKS_HEADING}
        </h2>

        {/* A timeline: each number sits on a hairline that runs down to the
            next one, so the steps read in order. */}
        <Reveal stagger className="mt-12 flex max-w-2xl flex-col">
          {STEPS.map(({ title, body }, index) => {
            const last = index === STEPS.length - 1;
            return (
              <div key={title} className="flex gap-4 md:gap-6">
                <div className="flex flex-col items-center">
                  <span className="grid size-10 shrink-0 place-items-center rounded-pill border border-hairline bg-surface text-title text-ink">
                    {index + 1}
                  </span>
                  {!last && (
                    <span aria-hidden="true" className="my-2 w-px flex-1 bg-hairline" />
                  )}
                </div>
                <div className={last ? "pt-1.5" : "pt-1.5 pb-10"}>
                  <h3 className="text-heading-3 text-ink">{title}</h3>
                  <p className="mt-2 text-body-sm text-ink-muted">{body}</p>
                </div>
              </div>
            );
          })}
        </Reveal>
      </Container>
    </section>
  );
}

/*
List off some capabilities
*/

const CAPABILITIES_HEADING = "You make the rules. Your link enforces them.";

const CAPABILITIES = [
  {
    Icon: IconShieldCheck,
    title: "You approve every booking",
    body: "Requests land on your week as pending. Accept or reject from your phone, and the slot stays held while you decide.",
  },
  {
    Icon: IconCalendarOff,
    title: "Close the book whenever you want",
    body: "Block a day, a long weekend, or a whole month. You control your schedule.",
  },
  {
    Icon: IconTimer,
    title: "No double-booking. Period.",
    body: "Once a time's taken, it's gone from your link. Even requests you haven't answered yet hold their spot.",
  },
];

export function Capabilities() {
  return (
    <section className="py-16 md:py-24 lg:py-32">
      <Container>
        <h2 className="max-w-3xl font-display text-display-2 text-ink">
          {CAPABILITIES_HEADING}
        </h2>

        <Reveal stagger className="mt-12 grid gap-4 md:grid-cols-3">
          {CAPABILITIES.map(({ Icon, title, body }) => (
            <div
              key={title}
              className="rounded-lg border border-hairline bg-surface p-6"
            >
              <span className="text-ink-secondary">
                <Icon />
              </span>
              <h3 className="mt-4 text-heading-3 text-ink">{title}</h3>
              <p className="mt-2 text-body-sm text-ink-muted">{body}</p>
            </div>
          ))}
        </Reveal>
      </Container>
    </section>
  );
}


/*
CTA band
*/

// { label: "See what works today", href: "#early-access" }.
const CTA_BAND = {
  heading: "Set it up tonight. Share your link tomorrow.",
  body: "Free, start to finish. No card needed.",
  primary: { label: "Create my booking link", href: "/signup" },
  secondary: { label: "See how it works", href: "#features" },
};

export function CtaBand() {
  return (
    <section id="get-started" className="py-16 md:py-24 lg:py-32">
      <Container>
        <Reveal className="rounded-2xl bg-deep px-6 py-16 text-center md:px-12 md:py-24">
          <h2 className="mx-auto max-w-2xl font-display text-heading-1 text-on-deep">
            {CTA_BAND.heading}
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-body-md text-on-deep">
            {CTA_BAND.body}
          </p>
          <div className="mt-8 flex flex-col items-center gap-4">
            <Cta href={CTA_BAND.primary.href} variant="on-deep">
              {CTA_BAND.primary.label}
            </Cta>
            <a
              href={CTA_BAND.secondary.href}
              className="inline-flex min-h-11 items-center rounded-md px-3 text-body-sm text-on-deep underline underline-offset-4 transition-opacity duration-120 ease-standard hover:opacity-80"
            >
              {CTA_BAND.secondary.label}
            </a>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}

/*
Constructs the actual LandingPage object that pieces together all the functions above 
*/
export default function LandingPage() {
  return (
    <div id="landing-root" className="overflow-x-clip bg-canvas-soft text-ink">
      <SiteHeader company />
      <main>
        <Hero />
        <Verticals />
        <HowItWorks />
        <Capabilities />
        <CtaBand />
      </main>
      <CompanyFooter />
    </div>
  );
}
