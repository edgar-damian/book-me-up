/**
 * What the profile form sends to PUT /dashboard/profile. The optional fields
 * are null when left blank. auto_accept is left out by onboarding, which has
 * no switch for it, so the saved value stays.
 */
export type SaveWorkerProfile = {
  slug: string;
  first_name: string;
  last_name: string;
  bio: string;
  public_email: string | null;
  public_phone: string | null;
  auto_accept?: boolean;
};

/**
 * The signed-in worker's own profile, hidden or live. is_active is true once
 * their page is public.
 */
export type MyWorkerProfile = {
  slug: string;
  first_name: string;
  last_name: string;
  bio: string;
  public_email: string | null;
  public_phone: string | null;
  is_active: boolean;
  auto_accept: boolean;
};

/**
 * What the shop form sends to PUT /dashboard/join-request: the slug of the shop
 * the worker wants to join.
 */
export type JoinShop = {
  slug: string;
};

/** One open day of a shop's posted hours, as HH:MM on the shop's clock. */
export type ShopDay = {
  open: string;
  close: string;
};

/**
 * What the add-shop form sends to POST /dashboard/shops. The optional fields
 * are null when left blank, and a day left out of hours is closed. The response
 * is the worker's chair at the new shop, as a MyChair.
 */
export type CreateShop = {
  slug: string;
  name: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  timezone: string;
  phone: string | null;
  email: string | null;
  description: string;
  hours: Partial<Record<"sun" | "mon" | "tue" | "wed" | "thu" | "fri" | "sat", ShopDay>>;
};

/**
 * One open day of a chair's week, in minutes after the shop's local midnight.
 * day_of_week runs 0 = Sunday to 6 = Saturday.
 */
export type ScheduleDay = {
  day_of_week: number;
  start_minute: number;
  end_minute: number;
  break_start_minute: number | null;
  break_end_minute: number | null;
};

/**
 * What the hours form sends to PUT /dashboard/chairs/{id}/schedule: the days
 * the chair is open. A day left out is closed.
 */
export type SaveSchedule = {
  days: ScheduleDay[];
};

/**
 * A shop the signed-in worker works at, or has asked to join, with the hours
 * set there. is_active is false until the shop's owner accepts, and
 * declined_at is set once the owner declines.
 */
export type MyChair = {
  id: string;
  shop: {
    slug: string;
    name: string;
  };
  is_active: boolean;
  declined_at: string | null;
  schedule_days: ScheduleDay[];
};

/**
 * One row of the services form. id is null for a service that isn't saved yet.
 */
export type SaveService = {
  id: string | null;
  title: string;
  description: string;
  price_cents: number;
  duration_min: number;
  buffer_after_min: number;
};

/**
 * What the services form sends to PUT /dashboard/services: the whole menu. A
 * saved service left out is turned off.
 */
export type SaveServices = {
  services: SaveService[];
};

/**
 * One of the signed-in worker's offered services, as the services form edits it.
 */
export type MyService = {
  id: string;
  title: string;
  description: string;
  price_cents: number;
  duration_min: number;
  buffer_after_min: number;
};

/** Every state an appointment can be in. */
export type AppointmentStatus = "PENDING" | "ACCEPTED" | "REJECTED" | "CANCELLED" | "COMPLETED" | "NO_SHOW";

/**
 * One booking at the worker's chair: what its row in the week shows, and what its
 * detail card adds. Every time is an absolute instant; the week's timezone puts it
 * on the shop's clock. hold_expires_at is set only while PENDING.
 */
export type MyAppointment = {
  id: string;
  starts_at: string;
  ends_at: string;
  duration_min: number;
  buffer_after_min: number;
  client_name: string;
  client_phone: string;
  client_email: string | null;
  client_notes: string | null;
  service_title: string;
  price_cents: number;
  status: AppointmentStatus;
  hold_expires_at: string | null;
  created_at: string;
};

/**
 * One day at a chair in the shop's calendar, as YYYY-MM-DD. day_off is true when
 * the chair has no hours that weekday, or the worker's time off covers all of them.
 */
export type MyDay = {
  day: string;
  day_off: boolean;
  appointments: MyAppointment[];
};

/**
 * What GET /dashboard/chairs/{chair}/appointments?week= returns: seven days, today
 * first on week 0, each later week starting seven days after the one before.
 */
export type MyWeek = {
  timezone: string;
  days: MyDay[];
};

/** The last ?week= the API accepts. Mirrors LAST_WEEK in supabase/dashboard.py. */
export const LAST_WEEK = 52;

/**
 * What GET /dashboard/chairs/{chair}/booking-requests returns: the bookings still
 * waiting on an answer, soonest first, whatever week they fall in.
 */
export type MyBookingRequests = {
  timezone: string;
  requests: MyAppointment[];
};

/**
 * What a request's Accept or Reject sends to PUT /dashboard/appointments/{id}/status,
 * where the response is the booking as a MyAppointment, or to
 * PUT /dashboard/join-requests/{id}, where it is an AnsweredJoinRequest.
 */
export type AnswerRequest = {
  status: "ACCEPTED" | "REJECTED";
};

/**
 * A worker waiting on a chair at a shop the signed-in user owns. id is the
 * chair's, and requested_at is when they asked, as an absolute instant.
 */
export type JoinRequest = {
  id: string;
  requested_at: string;
  shop: {
    slug: string;
    name: string;
  };
  worker: {
    first_name: string;
    last_name: string;
    bio: string;
    public_email: string | null;
    public_phone: string | null;
  };
};

/** A join request the owner answered, by its chair id, with the answer it got. */
export type AnsweredJoinRequest = {
  id: string;
  status: "ACCEPTED" | "REJECTED";
};

/**
 * One stretch of the time off form: whole days, both ends included, as
 * YYYY-MM-DD on the shop's calendar. id is null for a stretch not saved yet.
 */
export type SaveStretch = {
  id: string | null;
  first_day: string;
  last_day: string;
};

/**
 * What the time off form sends to PUT /dashboard/time-off?chair=: every
 * stretch still to come. A saved one left out is removed.
 */
export type SaveTimeOff = {
  stretches: SaveStretch[];
};

/**
 * A PENDING or ACCEPTED booking that falls in the worker's time off, at any of
 * their shops. shop is null once the worker can no longer see it.
 */
export type TimeOffConflict = {
  id: string;
  starts_at: string;
  duration_min: number;
  client_name: string;
  service_title: string;
  status: AppointmentStatus;
  shop: {
    slug: string;
    name: string;
    timezone: string;
  } | null;
};

/**
 * One stretch of the worker's time off, as whole days on the shop's calendar,
 * both ends included. bookings counts the conflicts that fall in it.
 */
export type MyStretch = {
  id: string;
  first_day: string;
  last_day: string;
  bookings: number;
};

/**
 * What GET and PUT /dashboard/time-off?chair= return: the worker's time off
 * still to come, soonest first, on that shop's calendar, with every booking it
 * overlaps. today is the shop's.
 */
export type MyTimeOff = {
  timezone: string;
  today: string;
  stretches: MyStretch[];
  conflicts: TimeOffConflict[];
};
