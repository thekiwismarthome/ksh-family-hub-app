"""Records what the Home Assistant integration's calendar rules (family_calendar/logic.py) do for a scripted scenario, so the
app's TypeScript port can be held to exactly the same answers (tests/calendar-golden.test.ts replays tests/golden/calendar.json).

Usage: python3 tools/gen_golden_calendar.py [path to ksh-family-hub/custom_components/ksh_family_hub/family_calendar/logic.py]
"""
import copy, importlib.util, json, sys
from datetime import date

path = sys.argv[1] if len(sys.argv) > 1 else "../ksh-family-hub/custom_components/ksh_family_hub/family_calendar/logic.py"
spec = importlib.util.spec_from_file_location("calendar_logic", path)
logic = importlib.util.module_from_spec(spec)
spec.loader.exec_module(logic)

counter = {"n": 0}
def fake_id():
    counter["n"] += 1
    return f"ev{counter['n']:04d}"
logic.new_id = fake_id

PEOPLE = {"adult": {"id": "p_adult", "role": "adult"}, "kid": {"id": "p_kid", "role": "child"}, "guest": {"id": "p_guest", "role": "guest"}}

def D(s): return date.fromisoformat(s)

def by_title(data, title):
    return next((e for e in data["events"] if e["title"] == title), None)

def run(data, op):
    k = op["op"]
    if k == "add":
        ev = logic.clean_event(op["raw"]); data["events"].append(ev); return {"event": ev}
    if k == "update":
        old = by_title(data, op["title"])
        if old is None: raise logic.CalendarError("That event no longer exists", "not_found")
        old.update(logic.clean_event(op["raw"], existing=old)); return {"event": old}
    if k == "delete":
        old = by_title(data, op["title"]); ident = old["id"] if old else "missing"
        data["events"] = [e for e in data["events"] if e["id"] != ident]; return {"deleted": True}
    if k == "expand":
        return logic.expand(data, D(op["start"]), D(op["end"]), PEOPLE.get(op.get("person")))
    if k == "occurs":
        ev = by_title(data, op["title"])
        return [logic.occurs_on(ev, D(d)) for d in op["days"]]
    if k == "settings":
        data["settings"] = logic.clean_settings(op["raw"], data["settings"]); return {"settings": data["settings"]}
    if k == "remind":
        data["reminded"][op["key"]] = True; return {"ok": True}
    if k == "prune":
        logic.prune(data, D(op["today"]), op.get("keep", 14)); return {"ok": True}
    raise SystemExit(f"unknown op {k}")

def days(start, n):
    from datetime import timedelta
    return [(D(start) + timedelta(days=i)).isoformat() for i in range(n)]

OPS = [
    # plain events
    {"op": "add", "raw": {"title": "School assembly", "date": "2026-11-26", "all_day": False, "start_time": "09:00", "end_time": "09:45", "category": "school", "emoji": "🏫", "people": ["p_kid", "p_kid", "p_kid2"], "remind": 30}},
    {"op": "add", "raw": {"title": "Dentist", "date": "2026-11-27", "all_day": False, "start_time": "14:30", "category": "medical", "location": "12 High St", "notes": "Bring the card", "remind": 60}},
    {"op": "add", "raw": {"title": "Camping trip", "date": "2026-12-04", "end_date": "2026-12-07", "category": "family", "emoji": "⛺"}},
    {"op": "add", "raw": {"title": "Zebra day", "date": "2026-11-27", "category": "nonsense"}},
    {"op": "add", "raw": {"title": "alpha day", "date": "2026-11-27", "all_day": True}},
    {"op": "add", "raw": {"title": "Early swim", "date": "2026-11-27", "all_day": False, "start_time": "07:00"}},
    {"op": "add", "raw": {"title": "Same time A", "date": "2026-11-27", "all_day": False, "start_time": "10:00"}},
    {"op": "add", "raw": {"title": "same time b", "date": "2026-11-27", "all_day": False, "start_time": "10:00"}},
    # repeats
    {"op": "add", "raw": {"title": "Daily meds", "date": "2026-11-20", "repeat": {"type": "daily", "until": "2026-12-01"}}},
    {"op": "add", "raw": {"title": "Football", "date": "2026-11-23", "all_day": False, "start_time": "16:00", "repeat": {"type": "weekly", "days": [3, 1, 1, 9, -1]}, "category": "sport"}},
    {"op": "add", "raw": {"title": "Bins", "date": "2026-11-26", "repeat": {"type": "weekly"}}},
    {"op": "add", "raw": {"title": "Every 2 weeks", "date": "2026-11-02", "repeat": {"type": "custom", "unit": "week", "every": 2, "days": [0, 4]}}},
    {"op": "add", "raw": {"title": "Month end", "date": "2026-01-31", "repeat": {"type": "custom", "unit": "month", "every": 1}}},
    {"op": "add", "raw": {"title": "Every 3 days", "date": "2026-11-01", "repeat": {"type": "custom", "unit": "day", "every": 3}}},
    {"op": "add", "raw": {"title": "Leap birthday", "date": "2024-02-29", "category": "birthday", "emoji": "🎂", "repeat": {"type": "yearly"}}},
    {"op": "add", "raw": {"title": "Mia birthday", "date": "2019-03-15", "category": "birthday", "repeat": {"type": "yearly"}, "end_date": "2030-01-01"}},
    {"op": "add", "raw": {"title": "Every 400 days", "date": "2026-11-01", "repeat": {"type": "custom", "unit": "day", "every": 9999}}},
    # mistakes
    {"op": "add", "raw": {"title": "   ", "date": "2026-11-26"}},
    {"op": "add", "raw": {"title": "x" * 81, "date": "2026-11-26"}},
    {"op": "add", "raw": {"title": "No date"}},
    {"op": "add", "raw": {"title": "Bad date", "date": "2026-13-45"}},
    {"op": "add", "raw": {"title": "Bad time", "date": "2026-11-26", "all_day": False, "start_time": "25:00"}},
    {"op": "add", "raw": {"title": "No start", "date": "2026-11-26", "all_day": False}},
    {"op": "add", "raw": {"title": "Backwards", "date": "2026-11-26", "all_day": False, "start_time": "10:00", "end_time": "09:00"}},
    {"op": "add", "raw": {"title": "Ends early", "date": "2026-11-26", "end_date": "2026-11-20"}},
    {"op": "add", "raw": {"title": "Odd repeat", "date": "2026-11-26", "repeat": {"type": "fortnightly"}}},
    {"op": "add", "raw": {"title": "Odd unit", "date": "2026-11-26", "repeat": {"type": "custom", "unit": "year"}}},
    {"op": "add", "raw": {"title": "Bad until", "date": "2026-11-26", "repeat": {"type": "daily", "until": "soon"}}},
    {"op": "add", "raw": {"title": "Overnight", "date": "2026-11-26", "end_date": "2026-11-27", "all_day": False, "start_time": "22:00", "end_time": "06:00"}},
    {"op": "add", "raw": {"title": "Long remind", "date": "2026-11-28", "remind": 999999, "emoji": "😀😀😀😀😀😀😀😀😀😀", "location": "L" * 150, "notes": "N" * 400}},
    {"op": "add", "raw": {"title": "Negative remind", "date": "2026-11-28", "remind": -5}},
    # changes
    {"op": "update", "title": "Dentist", "raw": {"start_time": "15:00", "remind": None, "notes": "Changed"}},
    {"op": "update", "title": "Dentist", "raw": {"all_day": True}},
    {"op": "update", "title": "Camping trip", "raw": {"repeat": {"type": "weekly", "days": [5]}}},
    {"op": "update", "title": "Camping trip", "raw": {"repeat": {"type": "none"}, "end_date": "2026-12-06"}},
    {"op": "update", "title": "Dentist", "raw": {"title": ""}},
    {"op": "update", "title": "Nothing here", "raw": {"title": "x"}},
    {"op": "delete", "title": "Zebra day"},
    {"op": "delete", "title": "Nothing here"},
    # reading the calendar
    {"op": "expand", "start": "2026-11-23", "end": "2026-12-06"},
    {"op": "expand", "start": "2026-11-26", "end": "2026-11-28", "person": "guest"},
    {"op": "expand", "start": "2026-11-26", "end": "2026-11-28", "person": "kid"},
    {"op": "expand", "start": "2026-11-26", "end": "2026-11-28", "person": "adult"},
    {"op": "expand", "start": "2027-02-27", "end": "2027-03-02"},
    {"op": "expand", "start": "2028-02-27", "end": "2028-03-01"},
    {"op": "expand", "start": "2026-11-01", "end": "2027-04-30"},
    {"op": "expand", "start": "2026-12-05", "end": "2026-12-01"},
    {"op": "occurs", "title": "Month end", "days": days("2026-11-25", 8) + ["2027-02-27", "2027-02-28", "2028-02-29", "2026-12-31"]},
    {"op": "occurs", "title": "Leap birthday", "days": ["2024-02-28", "2024-02-29", "2025-02-28", "2025-03-01", "2027-02-28", "2028-02-28", "2028-02-29"]},
    {"op": "occurs", "title": "Every 2 weeks", "days": days("2026-11-02", 30)},
    {"op": "occurs", "title": "Football", "days": days("2026-11-20", 14)},
    {"op": "occurs", "title": "Bins", "days": days("2026-11-24", 10)},
    {"op": "occurs", "title": "Daily meds", "days": days("2026-11-18", 18)},
    {"op": "occurs", "title": "Every 3 days", "days": days("2026-10-30", 12)},
    {"op": "occurs", "title": "Camping trip", "days": days("2026-12-02", 7)},
    # settings and housekeeping
    {"op": "settings", "raw": {"ha_calendars": ["calendar.family", "light.kitchen", "calendar.family", "calendar.work"], "show_chores": False}},
    {"op": "settings", "raw": {"show_chores": 1}},
    {"op": "settings", "raw": {}},
    {"op": "remind", "key": "ev0001:2026-11-26"},
    {"op": "remind", "key": "ev0001:2026-01-01"},
    {"op": "prune", "today": "2026-11-26"},
]

data = logic.empty_data()
steps = []
for op in OPS:
    step = {"op": op}
    try:
        step["result"] = copy.deepcopy(run(data, copy.deepcopy(op)))
    except logic.CalendarError as err:
        step["error"] = {"code": err.code, "message": err.message}
    step["data"] = copy.deepcopy(data)
    steps.append(step)

errors = sum(1 for s in steps if "error" in s)
with open("tests/golden/calendar.json", "w", encoding="utf8") as fh:
    json.dump({"people": PEOPLE, "steps": steps}, fh, ensure_ascii=False, separators=(",", ":"), default=str)
print(f"{len(steps)} steps, {errors} of them mistakes the rules refuse")
