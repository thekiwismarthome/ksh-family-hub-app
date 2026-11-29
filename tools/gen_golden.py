"""Records what the Home Assistant integration's chores rules (chores/logic.py) do for a long scripted scenario, so the app's
TypeScript port can be held to exactly the same answers (tests/golden.test.ts replays tests/golden/chores.json).

Usage: python3 tools/gen_golden.py [path to ksh-family-hub/custom_components/ksh_family_hub/chores/logic.py]
"""
import copy, importlib.util, json, sys
from datetime import date

path = sys.argv[1] if len(sys.argv) > 1 else "../ksh-family-hub/custom_components/ksh_family_hub/chores/logic.py"
spec = importlib.util.spec_from_file_location("chores_logic", path)
logic = importlib.util.module_from_spec(spec)
spec.loader.exec_module(logic)

counter = {"n": 0}
def fake_id():
    counter["n"] += 1
    return f"id{counter['n']:04d}"
logic.new_id = fake_id

PEOPLE = {
    "adult": {"id": "p_adult", "role": "adult"}, "adult2": {"id": "p_adult2", "role": "adult"},
    "kid": {"id": "p_kid", "role": "child"}, "kid2": {"id": "p_kid2", "role": "child"}, "guest": {"id": "p_guest", "role": "guest"},
}

def by_name(items, name, key="name"):
    return next(i for i in items if i[key] == name)

def D(s): return date.fromisoformat(s)

def red_id(data, nth):
    return data["redemptions"][nth]["id"] if nth < len(data["redemptions"]) else "missing-request"

def run(data, op):
    k = op["op"]
    a = PEOPLE.get(op.get("actor"))
    now = op.get("now", "2026-11-25T08:00:00+00:00")
    if k == "add_chore":
        c = logic.clean_chore(op["raw"], D(op["today"])); data["chores"].append(c); return {"chore": c}
    if k == "update_chore":
        old = by_name(data["chores"], op["name"]); old.update(logic.clean_chore(op["raw"], D(op["today"]), existing=old)); return {"chore": old}
    if k == "add_routine":
        r = logic.clean_routine(op["raw"]); data["routines"].append(r); return {"routine": r}
    if k == "add_reward":
        r = logic.clean_reward(op["raw"]); data["rewards"].append(r); return {"reward": r}
    if k == "complete": return logic.complete(data, by_name(data["chores"], op["chore"])["id"], D(op["day"]), a, now)
    if k == "approve": return logic.approve(data, by_name(data["chores"], op["chore"])["id"], D(op["day"]), a, now)
    if k == "reject": return logic.reject(data, by_name(data["chores"], op["chore"])["id"], D(op["day"]), a, op.get("note", ""))
    if k == "reopen": return logic.reopen(data, by_name(data["chores"], op["chore"])["id"], D(op["day"]), a, now)
    if k == "routine_step":
        r = by_name(data["routines"], op["routine"]); step = next((x for x in r["steps"] if x["text"] == op["step"]), {"id": "missing-step"})
        target = PEOPLE.get(op["target"]) if op.get("target") else None
        return logic.routine_step(data, r["id"], D(op["day"]), a, step["id"], op["done"], now, target)
    if k == "request_reward": return logic.request_reward(data, by_name(data["rewards"], op["reward"])["id"], a, now)
    if k == "approve_red": return logic.approve_redemption(data, red_id(data, op["nth"]), a, now)
    if k == "decline_red": return logic.decline_redemption(data, red_id(data, op["nth"]), a, now)
    if k == "cancel_red": return logic.cancel_redemption(data, red_id(data, op["nth"]), a)
    if k == "adjust": logic.adjust_points(data, PEOPLE[op["person"]]["id"], op["points"], op.get("reason", ""), now); return {"ok": True}
    if k == "set_celebration": logic.set_celebration(data, PEOPLE[op["person"]]["id"], op["style"]); return {"ok": True}
    if k == "pocket_set":
        pid = PEOPLE[op["person"]]["id"]; data["pocket"][pid] = logic.clean_pocket(op["raw"], data["pocket"].get(pid), D(op["today"])); return {"pocket": data["pocket"][pid]}
    if k == "pocket_due_apply":
        res = logic.pocket_due(data, D(op["today"])); logic.pocket_apply(data, res)
        return [{**r, "start": r["start"].isoformat(), "end": r["end"].isoformat()} for r in res]
    if k == "day_items": return logic.day_items(data, D(op["day"]))
    if k == "overdue": return logic.overdue_items(data, D(op["today"]), None)
    if k == "range": return logic.range_items(data, D(op["start"]), D(op["end"]))
    if k == "pending": return logic.pending(data)
    if k == "day_runs": return logic.day_runs(data, D(op["day"]))
    if k == "balances": return logic.balances(data)
    if k == "history": return logic.history(data)
    if k == "free_points": return {"free": logic.free_points(data, PEOPLE[op["person"]]["id"])}
    if k == "pocket_progress": return logic.pocket_progress(data, D(op["today"]))
    if k == "prune": logic.prune(data, D(op["today"]), op.get("keep", 120)); return {"ok": True}
    if k == "steps_for_day":
        r = by_name(data["routines"], op["routine"]); return [s["text"] for s in logic.steps_for_day(r, D(op["day"]))]
    raise SystemExit(f"unknown op {k}")

T = "2026-11-02"   # a Monday
ops = []
def add(**kw): ops.append(kw)

# --- chores and their recurrence ---------------------------------------------------------------------------------------
add(op="add_chore", today=T, raw={"name": "Make bed", "emoji": "🛏️", "points": 2, "assignees": ["p_kid"], "due_time": "07:30", "remind": True})
add(op="add_chore", today=T, raw={"name": "Feed the pets", "emoji": "🐶", "points": 3, "assignees": []})
add(op="add_chore", today=T, raw={"name": "Bins", "emoji": "🗑️", "points": 5, "assignees": ["p_kid", "p_kid2", "p_kid"], "recurrence": {"type": "weekly", "days": [3, 1, 3]}, "requires_approval": False})
add(op="add_chore", today=T, raw={"name": "Dentist", "points": 0, "recurrence": {"type": "once", "date": "2026-11-27"}, "assignees": ["p_kid2"]})
add(op="add_chore", today=T, raw={"name": "Pay rent", "points": 1, "recurrence": {"type": "custom", "unit": "month", "every": 1, "start": "2026-01-31"}, "assignees": ["p_adult"]})
add(op="add_chore", today=T, raw={"name": "Change sheets", "points": 4, "recurrence": {"type": "custom", "unit": "week", "every": 2, "start": "2026-11-02", "days": [5]}})
add(op="add_chore", today=T, raw={"name": "Every third day", "points": 1, "recurrence": {"type": "custom", "unit": "day", "every": 3, "start": "2026-11-02"}})
add(op="add_chore", today="2026-11-20", raw={"name": "Starts later", "points": 1, "start": "2026-12-01"})
add(op="add_chore", today=T, raw={"name": "Quiet one", "emoji": "🤫", "points": 1, "active": False})
add(op="add_chore", today=T, raw={"name": "  ", "points": 1})
add(op="add_chore", today=T, raw={"name": "Bad time", "due_time": "25:00"})
add(op="add_chore", today=T, raw={"name": "Bad repeat", "recurrence": {"type": "fortnightly"}})
add(op="add_chore", today=T, raw={"name": "Bad unit", "recurrence": {"type": "custom", "unit": "year"}})
add(op="add_chore", today=T, raw={"name": "x" * 81})
add(op="add_chore", today=T, raw={"name": "Lots of points", "points": 99999, "emoji": "🎉🎉🎉🎉🎉🎉🎉🎉🎉🎉"})
add(op="update_chore", today=T, name="Feed the pets", raw={"points": 4, "assignees": ["p_kid2"], "due_time": "17:30", "remind": True})
add(op="update_chore", today=T, name="Feed the pets", raw={"due_time": None})
for d in ["2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06", "2026-11-07", "2026-11-12", "2026-11-26", "2026-11-27", "2026-11-30", "2026-12-01", "2026-12-31", "2027-01-31", "2027-02-28", "2027-03-31"]:
    add(op="day_items", day=d)
add(op="range", start="2026-11-23", end="2026-12-02")

# --- doing, approving, undoing -----------------------------------------------------------------------------------------
add(op="complete", chore="Make bed", day="2026-11-23", actor="kid", now="2026-11-23T09:00:00+00:00")
add(op="pending")
add(op="complete", chore="Make bed", day="2026-11-23", actor="kid")           # already done
add(op="complete", chore="Make bed", day="2026-11-23", actor="kid2")          # not assigned
add(op="complete", chore="Make bed", day="2026-11-23", actor="guest")         # guest not assigned
add(op="complete", chore="Feed the pets", day="2026-11-23", actor="guest")    # guests can't do anyone's chores
add(op="approve", chore="Make bed", day="2026-11-23", actor="kid")            # child can't approve
add(op="approve", chore="Make bed", day="2026-11-23", actor="adult", now="2026-11-23T10:00:00+00:00")
add(op="approve", chore="Make bed", day="2026-11-23", actor="adult")          # nothing to approve
add(op="balances")
add(op="reopen", chore="Make bed", day="2026-11-23", actor="kid")             # child can't undo approved
add(op="reopen", chore="Make bed", day="2026-11-23", actor="adult", now="2026-11-23T11:00:00+00:00")
add(op="balances")
add(op="complete", chore="Make bed", day="2026-11-23", actor="kid", now="2026-11-23T12:00:00+00:00")   # a second cycle pays again
add(op="approve", chore="Make bed", day="2026-11-23", actor="adult", now="2026-11-23T12:30:00+00:00")
add(op="balances")
add(op="complete", chore="Make bed", day="2026-11-24", actor="adult", now="2026-11-24T08:00:00+00:00")  # adult completes it for the day
add(op="balances")
add(op="complete", chore="Bins", day="2026-11-24", actor="kid", now="2026-11-24T18:00:00+00:00")        # no approval needed: pays at once
add(op="complete", chore="Bins", day="2026-11-25", actor="kid")                                         # not due on a Wednesday
add(op="complete", chore="Dentist", day="2026-11-27", actor="kid2", now="2026-11-27T09:00:00+00:00")    # 0 points
add(op="reject", chore="Dentist", day="2026-11-27", actor="kid2")
add(op="reject", chore="Dentist", day="2026-11-27", actor="adult", note="n" * 200)
add(op="day_items", day="2026-11-27")
add(op="complete", chore="Dentist", day="2026-11-27", actor="kid2", now="2026-11-27T10:00:00+00:00")
add(op="reopen", chore="Dentist", day="2026-11-27", actor="kid")              # someone else's
add(op="reopen", chore="Dentist", day="2026-11-27", actor="kid2")             # takes it back
add(op="reopen", chore="Dentist", day="2026-11-27", actor="kid2")             # nothing to undo
add(op="complete", chore="Nope", day="2026-11-27", actor="kid2") if False else None
add(op="overdue", today="2026-11-25")
add(op="overdue", today="2026-11-30")
add(op="pending")
add(op="history")
add(op="range", start="2026-11-23", end="2026-11-26")

# --- routines ------------------------------------------------------------------------------------------------------
add(op="add_routine", raw={"name": "Morning", "emoji": "☀️", "kind": "morning", "points": 3, "assignees": ["p_kid", "p_kid2"], "steps": [
    {"text": "Get dressed", "emoji": "👕"}, {"text": "Eat breakfast", "emoji": "🥣", "days": [0, 1, 2, 3, 4, 5, 6]},
    {"text": "School bag", "emoji": "🎒", "days": [0, 1, 2, 3, 4]}, {"text": "Sports kit", "days": [2]}, {"text": "  "}]})
add(op="add_routine", raw={"name": "Empty", "steps": []})
add(op="add_routine", raw={"name": "Bedtime", "kind": "weird", "steps": [{"text": "Teeth"}], "assignees": []})
add(op="steps_for_day", routine="Morning", day="2026-11-25")   # Wed
add(op="steps_for_day", routine="Morning", day="2026-11-28")   # Sat
add(op="routine_step", routine="Morning", day="2026-11-28", actor="kid", step="Get dressed", done=True)
add(op="routine_step", routine="Morning", day="2026-11-28", actor="kid", step="School bag", done=True)    # not on Saturday
add(op="routine_step", routine="Morning", day="2026-11-28", actor="kid", step="Nonexistent", done=True)
add(op="routine_step", routine="Morning", day="2026-11-28", actor="kid", step="Eat breakfast", done=True, now="2026-11-28T08:10:00+00:00")
add(op="day_runs", day="2026-11-28")
add(op="balances")
add(op="routine_step", routine="Morning", day="2026-11-28", actor="kid", step="Eat breakfast", done=False)
add(op="routine_step", routine="Morning", day="2026-11-28", actor="kid", step="Eat breakfast", done=True, now="2026-11-28T08:20:00+00:00")  # already completed once: no second pay
add(op="balances")
add(op="routine_step", routine="Morning", day="2026-11-28", actor="guest", step="Get dressed", done=True)
add(op="routine_step", routine="Morning", day="2026-11-28", actor="kid", step="Get dressed", done=True, target="kid2")   # child for someone else
add(op="routine_step", routine="Morning", day="2026-11-28", actor="adult", step="Get dressed", done=True, target="kid2")
add(op="routine_step", routine="Morning", day="2026-11-28", actor="adult", step="Eat breakfast", done=True, target="kid2", now="2026-11-28T09:00:00+00:00")
add(op="routine_step", routine="Morning", day="2026-11-28", actor="adult", step="Get dressed", done=True, target="guest")
add(op="routine_step", routine="Bedtime", day="2026-11-28", actor="kid", step="Teeth", done=True, now="2026-11-28T20:00:00+00:00")
add(op="routine_step", routine="Bedtime", day="2026-11-28", actor="guest", step="Teeth", done=True)
add(op="day_runs", day="2026-11-28")
add(op="history")
add(op="set_celebration", person="kid", style="fireworks")
add(op="set_celebration", person="kid", style="confetti")

# --- points: adjusting and spending -------------------------------------------------------------------------------------
add(op="adjust", person="kid", points=10, reason="Bonus for helping")
add(op="adjust", person="kid", points=0)
add(op="adjust", person="kid", points=-200000)
add(op="add_reward", raw={"name": "Ice cream", "emoji": "🍦", "cost": 15})
add(op="add_reward", raw={"name": "Screen time", "cost": 100})
add(op="add_reward", raw={"name": "Free", "cost": 0})
add(op="add_reward", raw={"name": "", "cost": 5})
add(op="free_points", person="kid")
add(op="request_reward", reward="Screen time", actor="kid")                   # too expensive
add(op="request_reward", reward="Ice cream", actor="kid", now="2026-11-28T12:00:00+00:00")
add(op="free_points", person="kid")
add(op="request_reward", reward="Ice cream", actor="guest")
add(op="approve_red", nth=0, actor="kid")
add(op="approve_red", nth=0, actor="adult", now="2026-11-28T13:00:00+00:00")
add(op="approve_red", nth=0, actor="adult")
add(op="balances")
add(op="adjust", person="kid2", points=40, reason="Birthday bonus")
add(op="request_reward", reward="Ice cream", actor="kid2", now="2026-11-28T14:00:00+00:00")
add(op="free_points", person="kid2")
add(op="decline_red", nth=1, actor="kid")
add(op="decline_red", nth=1, actor="adult", now="2026-11-28T15:00:00+00:00")
add(op="decline_red", nth=1, actor="adult")
add(op="approve_red", nth=1, actor="adult")
add(op="free_points", person="kid2")
add(op="request_reward", reward="Ice cream", actor="adult", now="2026-11-28T16:00:00+00:00")     # adults need points too
add(op="adjust", person="adult", points=40, reason="Starting balance")
add(op="request_reward", reward="Ice cream", actor="adult", now="2026-11-28T17:00:00+00:00")     # adult: approved straight away
add(op="request_reward", reward="Ice cream", actor="kid2", now="2026-11-29T09:00:00+00:00")
add(op="request_reward", reward="Ice cream", actor="kid2", now="2026-11-29T09:05:00+00:00")
add(op="free_points", person="kid2")
add(op="cancel_red", nth=3, actor="kid")                       # someone else's
add(op="cancel_red", nth=3, actor="kid2")                      # their own
add(op="cancel_red", nth=1, actor="kid2")                      # already declined
add(op="approve_red", nth=3, actor="adult2", now="2026-11-29T10:00:00+00:00")
add(op="request_reward", reward="Ice cream", actor="kid2", now="2026-11-29T11:00:00+00:00")
add(op="cancel_red", nth=4, actor="adult")                     # an adult can cancel anyone's
add(op="adjust", person="kid2", points=-100, reason="Correction")
add(op="approve_red", nth=2, actor="adult2")
add(op="free_points", person="kid2")
add(op="set_celebration", person="kid2", style="off")
add(op="history")

# --- pocket money --------------------------------------------------------------------------------------------------
add(op="pocket_set", person="kid", today="2026-11-04", raw={"enabled": True, "period": "week", "points": 8, "amount": 500, "account": "bank"})
add(op="pocket_set", person="kid2", today="2026-11-09", raw={"enabled": True, "period": "month", "points": 5, "amount": 1000, "account": "cash"})
add(op="pocket_set", person="kid", today="2026-11-04", raw={"period": "yearly"})
add(op="pocket_set", person="kid", today="2026-11-04", raw={"account": "piggy"})
add(op="pocket_set", person="kid", today="2026-11-04", raw={"points": 0})
add(op="pocket_progress", today="2026-11-28")
add(op="pocket_progress", today="2026-11-04")
add(op="pocket_due_apply", today="2026-11-28")
add(op="pocket_due_apply", today="2026-11-29")
add(op="pocket_due_apply", today="2026-12-01")
add(op="pocket_due_apply", today="2027-02-01")
add(op="pocket_progress", today="2027-02-02")
add(op="pocket_set", person="kid", today="2027-02-02", raw={"period": "month"})
add(op="pocket_progress", today="2027-02-02")

# --- housekeeping --------------------------------------------------------------------------------------------------
add(op="prune", today="2027-06-01", keep=120)
add(op="day_items", day="2026-11-28")
add(op="pending")
add(op="balances")

ops = [o for o in ops if o]
# --- a weekend job: one job over two days ------------------------------------------------------------------------------
add(op="add_chore", today="2027-04-01", raw={"name": "Mow the lawn", "points": 6, "recurrence": {"type": "weekly", "days": [6, 5], "any": True}, "due_time": "12:00", "remind": True})
add(op="add_chore", today="2027-04-01", raw={"name": "One day only", "points": 1, "recurrence": {"type": "weekly", "days": [5], "any": True}})
add(op="day_items", day="2027-04-03")
add(op="day_items", day="2027-04-04")
add(op="overdue", today="2027-04-04")
add(op="overdue", today="2027-04-05")
add(op="complete", chore="Mow the lawn", day="2027-04-04", actor="kid", now="2027-04-04T09:00:00+00:00")
add(op="complete", chore="Mow the lawn", day="2027-04-03", actor="kid")                 # already done for the weekend
add(op="day_items", day="2027-04-03")
add(op="pending")
add(op="reject", chore="Mow the lawn", day="2027-04-04", actor="adult", note="Again")
add(op="complete", chore="Mow the lawn", day="2027-04-03", actor="kid", now="2027-04-04T10:00:00+00:00")
add(op="approve", chore="Mow the lawn", day="2027-04-04", actor="adult", now="2027-04-04T11:00:00+00:00")
add(op="balances")
add(op="overdue", today="2027-04-05")
add(op="day_items", day="2027-04-10")
add(op="reopen", chore="Mow the lawn", day="2027-04-04", actor="adult", now="2027-04-05T09:00:00+00:00")
add(op="range", start="2027-04-02", end="2027-04-12")

data = logic.empty_data()
steps = []
for op in ops:
    try:
        res = run(data, copy.deepcopy(op))
        steps.append({"op": op, "result": json.loads(json.dumps(res, default=str)), "data": json.loads(json.dumps(data, default=str))})
    except logic.ChoreError as err:
        steps.append({"op": op, "error": {"code": err.code, "message": err.message}, "data": json.loads(json.dumps(data, default=str))})

out = {"people": PEOPLE, "steps": steps}
with open("tests/golden/chores.json", "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, indent=1, sort_keys=True)
print(f"{len(steps)} steps; errors: {sum('error' in s for s in steps)}")
