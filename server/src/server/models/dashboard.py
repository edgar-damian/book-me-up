"""
Bodies and responses for the worker dashboard. Everything here is the caller's
own data, or a request to join a shop they own, read and written as the caller
so RLS applies.
"""

from datetime import date
from enum import StrEnum
from typing import Literal, Self
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import AwareDatetime, BaseModel, Field, field_validator, model_validator

from server.models.public_models import Status

# Same shape as the slug checks on worker_profile and establishment.
SLUG_PATTERN = r"^[a-z0-9]+(-[a-z0-9]+)*$"
# Same shape as worker_profile_public_phone_e164_ck.
E164_PATTERN = r"^\+[1-9][0-9]{1,14}$"


class SaveWorkerProfile(BaseModel):
    """
    What the profile form posts. save_profile tidies the names, bio, and email.
    The slug and phone are checked here because the table's check constraints
    reject anything else, which would surface as a 503. auto_accept is None from
    onboarding, which has no switch for it, and None leaves the saved value as is.
    """

    slug: str = Field(
        description="The end of the page's address",
        max_length=60,
        pattern=SLUG_PATTERN,
    )
    first_name: str
    last_name: str
    bio: str = ""
    public_email: str | None = None
    public_phone: str | None = Field(None, description="E.164", pattern=E164_PATTERN)
    auto_accept: bool | None = None


class MyWorkerProfile(BaseModel):
    """
    The caller's own worker profile, hidden or live. is_active is true once the
    page is public.
    """

    slug: str
    first_name: str
    last_name: str
    bio: str
    public_email: str | None = None
    public_phone: str | None = None
    is_active: bool
    auto_accept: bool


class JoinShop(BaseModel):
    """What the shop form posts: the slug of the shop the worker wants to join."""

    slug: str = Field(
        description="The end of the shop page's address",
        max_length=60,
        pattern=SLUG_PATTERN,
    )


class ShopDay(BaseModel):
    """
    One open day of a shop's posted hours, as HH:MM on the shop's clock. Display
    only: a worker's own hours at the shop are what limit bookings.
    """

    open: str = Field(pattern=r"^([01][0-9]|2[0-3]):[0-5][0-9]$")
    close: str = Field(pattern=r"^([01][0-9]|2[0-3]):[0-5][0-9]$")

    @model_validator(mode="after")
    def _closes_after_it_opens(self) -> Self:
        # Zero-padded HH:MM sorts as text.
        if self.close <= self.open:
            raise ValueError("A shop has to close after it opens")
        return self


class CreateShop(BaseModel):
    """
    What the add-shop form posts. create_shop tidies the text and email. The
    slug, phone, time zone, and hours are checked here because the table rejects
    a bad slug or time zone, which would surface as a 503. A day left out of
    hours is closed.
    """

    slug: str = Field(
        description="The end of the shop page's address",
        max_length=60,
        pattern=SLUG_PATTERN,
    )
    name: str
    address: str
    city: str
    state: str
    zip: str
    timezone: str = Field(description="IANA, e.g. America/Boise")
    phone: str | None = Field(None, description="E.164", pattern=E164_PATTERN)
    email: str | None = None
    description: str = ""
    hours: dict[Literal["sun", "mon", "tue", "wed", "thu", "fri", "sat"], ShopDay] = {}

    @field_validator("timezone")
    @classmethod
    def _known_zone(cls, value: str) -> str:
        try:
            ZoneInfo(value)
        except (ZoneInfoNotFoundError, ValueError) as exc:
            raise ValueError("Choose a valid time zone") from exc
        return value


class ScheduleDay(BaseModel):
    """
    One open day of a chair's week, in minutes from the shop's local midnight,
    with day_of_week 0 = Sunday. The checks mirror the table's, so a bad day is
    a 422 rather than a refused write.
    """

    day_of_week: int = Field(ge=0, le=6)
    start_minute: int = Field(ge=0, le=1440)
    end_minute: int = Field(ge=0, le=1440)
    break_start_minute: int | None = Field(None, ge=0, le=1440)
    break_end_minute: int | None = Field(None, ge=0, le=1440)

    @model_validator(mode="after")
    def _fits_the_day(self) -> Self:
        if self.start_minute >= self.end_minute:
            raise ValueError("A day has to end after it starts")
        if (self.break_start_minute is None) != (self.break_end_minute is None):
            raise ValueError("A break needs a start and an end")
        if self.break_start_minute is not None and not (
            self.start_minute <= self.break_start_minute < self.break_end_minute <= self.end_minute
        ):
            raise ValueError("A break has to fit inside the day")
        return self


class SaveSchedule(BaseModel):
    """What the hours form posts: the days a chair is open. A day left out is closed."""

    days: list[ScheduleDay] = Field(min_length=1, max_length=7)

    @model_validator(mode="after")
    def _one_row_per_day(self) -> Self:
        if len({d.day_of_week for d in self.days}) != len(self.days):
            raise ValueError("Each day can only appear once")
        return self


class MyChair(BaseModel):
    """
    A shop the caller works at, or has asked to join, with the hours set there.
    is_active is false until the shop's owner accepts, and declined_at is set once
    the owner declines.
    """

    class Shop(BaseModel):
        slug: str
        name: str

    id: UUID
    shop: Shop
    is_active: bool
    declined_at: AwareDatetime | None = None
    schedule_days: list[ScheduleDay]


class SaveService(BaseModel):
    """
    One row of the services form. id is set when the service already exists;
    save_services tidies the title and description.
    """

    id: UUID | None = None
    title: str
    description: str = ""
    price_cents: int = Field(ge=0, le=10_000_000)
    duration_min: int = Field(gt=0, le=1440)
    buffer_after_min: int = Field(0, ge=0, le=480)


class SaveServices(BaseModel):
    """
    What the services form posts: the whole menu. A saved service left out is
    turned off rather than deleted, so an appointment that points at it keeps working.
    """

    services: list[SaveService] = Field(min_length=1, max_length=50)

    @model_validator(mode="after")
    def _each_id_once(self) -> Self:
        ids = [s.id for s in self.services if s.id is not None]
        if len(set(ids)) != len(ids):
            raise ValueError("Each service can only appear once")
        return self


class MyService(BaseModel):
    """One of the caller's offered services, as the services form edits it."""

    id: UUID
    title: str
    description: str
    price_cents: int
    duration_min: int
    buffer_after_min: int


class MyAppointment(BaseModel):
    """
    One booking at the caller's chair: what its row in the week shows, and what its
    detail card adds, including how to reach the client. The fields are also the
    select list. hold_expires_at is set only while PENDING.
    """

    id: UUID
    starts_at: AwareDatetime
    ends_at: AwareDatetime
    duration_min: int
    buffer_after_min: int
    client_name: str
    client_phone: str
    client_email: str | None = None
    client_notes: str | None = None
    service_title: str
    price_cents: int
    status: Status
    hold_expires_at: AwareDatetime | None = None
    created_at: AwareDatetime


class MyDay(BaseModel):
    """
    One day at a chair, in the shop's calendar. day_off is true when the chair has
    no hours that weekday, or the caller's time off covers all of them.
    """

    day: date
    day_off: bool
    appointments: list[MyAppointment]


class MyWeek(BaseModel):
    """The caller's next seven days at one chair, today first, in the shop's time zone."""

    timezone: str
    days: list[MyDay]


class MyBookingRequests(BaseModel):
    """
    The caller's bookings at one chair still waiting on an answer, soonest first,
    whatever week they fall in, in the shop's time zone.
    """

    timezone: str
    requests: list[MyAppointment]


class Answer(StrEnum):
    """How a booking request or a join request is answered. Narrower than Status on purpose."""

    ACCEPTED = "ACCEPTED"
    REJECTED = "REJECTED"


class AnswerRequest(BaseModel):
    """What a request's Accept or Reject posts. Any other status is a 422."""

    status: Answer


class JoinRequest(BaseModel):
    """
    A worker waiting on a chair at a shop the caller owns. id is the chair's, and
    requested_at is when they asked. The fields are also the select list, so the
    worker's booking settings stay unread.
    """

    class Shop(BaseModel):
        slug: str
        name: str

    class Worker(BaseModel):
        first_name: str
        last_name: str
        bio: str
        public_email: str | None = None
        public_phone: str | None = None

    id: UUID
    requested_at: AwareDatetime
    shop: Shop
    worker: Worker


class AnsweredJoinRequest(BaseModel):
    """A join request the caller answered, by its chair id, with the answer it got."""

    id: UUID
    status: Answer


# A calendar's reach, so a day's midnight can always be turned into an instant.
_EARLIEST_DAY = date(2000, 1, 1)
_LATEST_DAY = date(2100, 12, 31)


class SaveStretch(BaseModel):
    """
    One stretch of the time off form: whole days, both ends included, on the
    calendar of the shop the form was opened at. id is set when the stretch
    already exists.
    """

    id: UUID | None = None
    first_day: date = Field(ge=_EARLIEST_DAY, le=_LATEST_DAY)
    last_day: date = Field(ge=_EARLIEST_DAY, le=_LATEST_DAY)

    @model_validator(mode="after")
    def _ends_after_it_starts(self) -> Self:
        if self.last_day < self.first_day:
            raise ValueError("Time off has to end on or after its first day")
        return self


class SaveTimeOff(BaseModel):
    """
    What the time off form posts: every stretch still to come. A saved stretch
    left out is removed, so an empty list clears the caller's time off.
    """

    stretches: list[SaveStretch] = Field(max_length=50)

    @model_validator(mode="after")
    def _each_id_once(self) -> Self:
        ids = [s.id for s in self.stretches if s.id is not None]
        if len(set(ids)) != len(ids):
            raise ValueError("Each stretch can only appear once")
        return self


class TimeOffConflict(BaseModel):
    """
    A PENDING or ACCEPTED booking that falls in the caller's time off. The
    fields are also the select list, so the client's phone, email, and notes
    stay unread. shop is None once the caller can no longer see the shop.
    """

    class Shop(BaseModel):
        slug: str
        name: str
        timezone: str

    id: UUID
    starts_at: AwareDatetime
    duration_min: int
    client_name: str
    service_title: str
    status: Status
    shop: Shop | None = None


class MyStretch(BaseModel):
    """
    One stretch of the caller's time off, as whole days on a shop's calendar,
    both ends included. bookings counts the conflicts that fall in it.
    """

    id: UUID
    first_day: date
    last_day: date
    bookings: int


class MyTimeOff(BaseModel):
    """
    The caller's time off still to come, soonest first, on the calendar of one
    of their shops, with every booking it overlaps. today is that shop's.
    """

    timezone: str
    today: date
    stretches: list[MyStretch]
    conflicts: list[TimeOffConflict]
