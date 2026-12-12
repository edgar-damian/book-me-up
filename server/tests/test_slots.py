"""
No offered slot overlaps a break, time off, or an existing booking, buffer
included. _iter_day_slots is the one definition of bookable, so most of this
runs it directly. Each case asserts the exact list, which catches a slot that
overlaps and one that is wrongly withheld, such as a slot ending right where
a blocker starts. The route tests show steps 1 and 2 apply the same rule, and
test_appointments.py covers step 3.
"""

from collections import defaultdict
from datetime import UTC, date, datetime, time, timedelta
from unittest.mock import MagicMock, patch
from uuid import uuid4
from zoneinfo import ZoneInfo

import pytest

from server.models.booking import DatesAvailable
from server.supabase import booking
from server.supabase.booking import _Context, _iter_day_slots, _open_intervals, _ScheduleDay

DAY = date(2030, 1, 15)  # a Tuesday, day_of_week 2
NEXT_DAY = DAY + timedelta(days=1)
CHICAGO = ZoneInfo("America/Chicago")
LONG_AGO = datetime(2000, 1, 1, tzinfo=UTC)


def at(hh: int, mm: int = 0, zone: ZoneInfo = UTC, day: date = DAY) -> datetime:
    """A wall-clock time on `day` in `zone`, as a UTC instant."""
    return datetime.combine(day, time(hh, mm), tzinfo=zone).astimezone(UTC)


def minute(clock: str) -> int:
    hh, mm = clock.split(":")
    return int(hh) * 60 + int(mm)


def hours(start: str, end: str, brk: tuple[str, str] | None = None) -> _ScheduleDay:
    return _ScheduleDay(
        day_of_week=2,
        start_minute=minute(start),
        end_minute=minute(end),
        break_start_minute=minute(brk[0]) if brk else None,
        break_end_minute=minute(brk[1]) if brk else None,
    )


def offered(sched: _ScheduleDay, slot_min: int, busy=(), zone: ZoneInfo = UTC) -> list[datetime]:
    return list(_iter_day_slots(DAY, sched, zone, slot_min, LONG_AGO, list(busy)))


def clock(slots: list[datetime], zone: ZoneInfo = UTC) -> list[str]:
    return [s.astimezone(zone).strftime("%H:%M") for s in slots]


def overlaps(start: datetime, slot_min: int, lo: datetime, hi: datetime) -> bool:
    """Half-open, like the slot math: touching ends don't overlap."""
    return start < hi and start + timedelta(minutes=slot_min) > lo


@pytest.mark.parametrize(
    ("brk", "windows"),
    [
        (("11:00", "12:00"), [(540, 660), (720, 780)]),
        (("09:00", "10:00"), [(600, 780)]),
        (None, [(540, 780)]),
    ],
    ids=["midday", "at-opening", "none"],
)
def test_a_break_splits_the_open_day(brk, windows):
    assert _open_intervals(hours("09:00", "13:00", brk)) == windows


def test_no_slot_or_its_buffer_runs_into_the_break():
    # 45 minutes plus a 15 minute buffer occupy the chair for 60.
    slots = offered(hours("09:00", "13:00", ("11:00", "12:00")), 60)

    assert clock(slots) == ["09:00", "09:15", "09:30", "09:45", "10:00", "12:00"]
    assert not any(overlaps(s, 60, at(11), at(12)) for s in slots)


def test_no_slot_starts_inside_a_bookings_buffer():
    # Booked 10:00 to 10:30, then a 15 minute buffer to 10:45 (block_ends_at).
    slots = offered(hours("09:00", "13:00"), 30, busy=[(at(10), at(10, 45))])

    assert clock(slots) == [
        "09:00", "09:15", "09:30",
        "10:45", "11:00", "11:15", "11:30", "11:45", "12:00", "12:15", "12:30",
    ]  # fmt: skip


def test_no_slot_whose_own_buffer_reaches_a_booking():
    # 10:15 would end at 11:00, but its 15 minute buffer would overlap the 11:00 booking.
    slots = offered(hours("09:00", "13:00"), 60, busy=[(at(11), at(11, 30))])

    assert clock(slots) == ["09:00", "09:15", "09:30", "09:45", "10:00", "11:30", "11:45", "12:00"]


@pytest.mark.parametrize(
    ("off", "expected"),
    [
        ((at(10), at(12)), ["09:00", "09:15", "09:30", "12:00", "12:15", "12:30"]),
        ((at(0), at(0, day=NEXT_DAY)), []),
        (
            (at(18, day=DAY - timedelta(days=1)), at(10)),
            [
                "10:00",
                "10:15",
                "10:30",
                "10:45",
                "11:00",
                "11:15",
                "11:30",
                "11:45",
                "12:00",
                "12:15",
                "12:30",
            ],
        ),
    ],
    ids=["part-of-the-day", "whole-day", "from-the-day-before"],
)
def test_no_slot_overlaps_time_off(off, expected):
    slots = offered(hours("09:00", "13:00"), 30, busy=[off])

    assert clock(slots) == expected
    assert not any(overlaps(s, 30, *off) for s in slots)


# A Chicago chair with a break, a 14:00 booking that runs to 15:00 with its
# buffer, and time off from 16:00. Slots take 60 minutes.
WORKDAY = hours("09:00", "17:00", ("12:00", "13:00"))
BOOKED = (at(14, zone=CHICAGO), at(15, zone=CHICAGO))
OFF = (at(16, zone=CHICAGO), at(17, zone=CHICAGO))
CLEAR_OF_ALL = [
    "09:00", "09:15", "09:30", "09:45", "10:00", "10:15", "10:30", "10:45", "11:00",
    "13:00", "15:00",
]  # fmt: skip


def test_no_slot_overlaps_any_blocker_on_the_shops_clock():
    slots = offered(WORKDAY, 60, busy=[BOOKED, OFF], zone=CHICAGO)

    assert clock(slots, CHICAGO) == CLEAR_OF_ALL
    assert slots[0] == datetime(2030, 1, 15, 15, 0, tzinfo=UTC)  # 09:00 CST
    lunch = (at(12, zone=CHICAGO), at(13, zone=CHICAGO))
    assert not any(overlaps(s, 60, *blocker) for s in slots for blocker in (lunch, BOOKED, OFF))


@pytest.fixture
def views():
    """public_db with one mock per table, so each read's chain stays apart."""
    with patch.object(booking, "public_db") as public_db:
        tables = defaultdict(MagicMock)
        public_db.table.side_effect = tables.__getitem__
        yield tables


def _answer(table: MagicMock, rows: list[dict]) -> None:
    chain = table.select.return_value.eq.return_value.lt.return_value.gt.return_value
    chain.execute.return_value = MagicMock(data=rows)


def test_busy_holds_each_booking_through_its_buffer(views):
    _answer(
        views["appointment_busy"],
        [{"starts_at": at(10).isoformat(), "block_ends_at": at(10, 45).isoformat()}],
    )
    _answer(
        views["worker_time_off_busy"], [{"starts": at(13).isoformat(), "ends": at(15).isoformat()}]
    )

    busy = booking._fetch_busy(uuid4(), at(0), at(0, day=NEXT_DAY))

    assert busy == [(at(10), at(10, 45)), (at(13), at(15))]
    assert set(views) == {"appointment_busy", "worker_time_off_busy"}
    cols = [c.strip() for c in views["appointment_busy"].select.call_args.args[0].split(",")]
    assert "block_ends_at" in cols
    assert "ends_at" not in cols


BASE = f"/booking/establishment/{uuid4()}/worker/{uuid4()}/service/{uuid4()}"


def _chicago_chair() -> _Context:
    """Stands in for _load_context: open Tuesdays only, 45 minutes plus a 15 minute buffer."""
    return _Context(
        chair_id=uuid4(),
        tz="America/Chicago",
        zone=CHICAGO,
        by_dow={2: WORKDAY},
        service_title="Skin fade",
        worker_name="Ricky Reyes",
        worker_slug="ricky-cuts",
        establishment=DatesAvailable.Establishment(
            name="Downtown Cuts",
            address="512 Congress Ave",
            city="Austin",
            state="TX",
            zip="78701",
        ),
        price_cents=3500,
        duration_min=45,
        buffer_after_min=15,
        slot_min=60,
        auto_accept=True,
        hold_expiry_hours=24,
        lead_instant=LONG_AGO,
        window_start=DAY,
        window_end=DAY + timedelta(days=6),
    )


@pytest.fixture
def busy():
    """The chair above, busy with the Chicago case's booking and time off. Yields that mock."""
    with (
        patch.object(booking, "_load_context", return_value=_chicago_chair()),
        patch.object(booking, "_fetch_busy", return_value=[BOOKED, OFF]) as fetch,
    ):
        yield fetch


def test_the_times_step_lists_only_slots_clear_of_every_blocker(client, busy):
    r = client.get(f"{BASE}/times", params={"day": DAY.isoformat()})

    assert r.status_code == 200
    slots = r.json()["valid_slots"]
    starts = [datetime.fromisoformat(s["start_time"]) for s in slots]
    assert clock(starts, CHICAGO) == CLEAR_OF_ALL
    # The client sees the 45 minutes, never the buffer.
    lengths = {datetime.fromisoformat(s["end_time"]) - start for s, start in zip(slots, starts)}
    assert lengths == {timedelta(minutes=45)}


@pytest.mark.parametrize(
    ("blocked", "dates"),
    [
        ([BOOKED, OFF], [DAY.isoformat()]),
        ([(at(0, zone=CHICAGO), at(0, zone=CHICAGO, day=NEXT_DAY))], []),
    ],
    ids=["some-slots-left", "time-off-all-day"],
)
def test_the_dates_step_drops_a_day_with_no_slot_left(client, busy, blocked, dates):
    busy.return_value = blocked

    r = client.get(f"{BASE}/dates")

    assert r.status_code == 200
    assert r.json()["dates"] == dates
