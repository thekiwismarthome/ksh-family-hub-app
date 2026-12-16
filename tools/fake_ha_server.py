"""A stand-in for Home Assistant, for testing the app's sync.

It runs the integration's REAL sync backend and adapters (custom_components/ksh_family_hub/sync/) over in-memory copies of the
hub's stores, and speaks Home Assistant's websocket protocol (auth_required / auth / auth_ok, numbered commands, results,
subscriptions). A few extra "test/..." commands let a test change the server's data the way a web card would.

Usage: python3 tools/fake_ha_server.py [--port N] [--token T] [--integration path/to/custom_components/ksh_family_hub]
Prints "PORT <n>" once it is listening.
"""
from __future__ import annotations

import argparse
import asyncio
import copy
import datetime
import importlib.util
import json
import sys
import types
from pathlib import Path

import websockets

ap = argparse.ArgumentParser()
ap.add_argument("--port", type=int, default=0)
ap.add_argument("--token", default="test-token")
ap.add_argument("--integration", default=str(Path(__file__).resolve().parents[2] / "ksh-family-hub/custom_components/ksh_family_hub"))
args = ap.parse_args()
ROOT = Path(args.integration)


def load_package(name: str, path: Path):
    pkg = types.ModuleType(name)
    pkg.__path__ = [str(path)]
    sys.modules[name] = pkg
    return pkg


def load_file(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    sys.modules[name] = mod
    spec.loader.exec_module(mod)
    return mod


load_package("kshsync", ROOT / "sync")
core = load_file("kshsync.core", ROOT / "sync/core.py")
adapters = load_file("kshsync.adapters", ROOT / "sync/adapters.py")
shop_models = load_file("kshshop_models", ROOT / "shopping/models.py")
rec_models = load_file("kshrec_models", ROOT / "recipes/models.py")
chores_logic = load_file("kshchores_logic", ROOT / "chores/logic.py")
cal_logic = load_file("kshcal_logic", ROOT / "family_calendar/logic.py")
fin_logic = load_file("kshfin_logic", ROOT / "family_finance/logic.py")

TOKEN = args.token
ROLES = ("adult", "child", "guest")
COLOURS = ["#4fd1a1", "#f59a4d", "#6f80f2", "#e8639f", "#3db6cc", "#e2ac3f", "#cf6fb6", "#e46d5e"]
EVENTS: list[str] = []        # what the hub would have announced, for the tests to read
STATES: list[dict] = []       # Home Assistant's own entity states (only what a test puts there)


class FakeStore:
    def __init__(self, empty, tag):
        self.data = empty()
        self.lock = asyncio.Lock()
        self.tag = tag

    async def async_save(self):
        EVENTS.append(f"ksh_{self.tag}_updated")


class FakePeople:
    def __init__(self):
        self._people = []

    async def load(self):
        return self._people

    async def all(self):
        return self._people

    async def save(self):
        EVENTS.append("ksh_family_hub_people_updated")


class Cat:
    def __init__(self, id):
        self.id = id


class FakeShopping:
    def __init__(self):
        self._lists, self._items = {}, {}
        self._categories = [Cat(c) for c in ("produce", "dairy", "other")]

    async def _save_lists(self):
        pass

    async def _save_items(self):
        pass


class FakeRecipes:
    def __init__(self):
        self._recipes, self._meal_plans = {}, {}

    async def _save_recipes(self):
        pass

    async def _save_meal_plans(self):
        pass


S = {
    "people": FakePeople(), "chores": FakeStore(chores_logic.empty_data, "chores"), "calendar": FakeStore(cal_logic.empty_data, "calendar"),
    "finance": FakeStore(fin_logic.empty_data, "finance"), "shopping": FakeShopping(), "recipes": FakeRecipes(),
}
_now = lambda: "2026-11-25T08:00:00+00:00"  # noqa: E731
BACKEND = core.Backend({
    "people": adapters.PeopleAdapter(S["people"], ROLES, COLOURS, _now),
    "chores": adapters.StoreAdapter("chores", S["chores"], chores_logic.empty_data, {k: list if isinstance(v, list) else dict for k, v in chores_logic.empty_data().items()}),
    "calendar": adapters.StoreAdapter("calendar", S["calendar"], cal_logic.empty_data, {"events": list, "settings": dict, "reminded": dict}),
    "finance": adapters.StoreAdapter("finance", S["finance"], fin_logic.empty_data, {"transactions": list}),
    "shopping": adapters.ShoppingAdapter(S["shopping"], shop_models.ShoppingList, shop_models.Item),
    "recipes": adapters.RecipesAdapter(S["recipes"], rec_models.Recipe, rec_models.MealPlanEntry, ["breakfast", "lunch", "dinner", "snack", "dessert"]),
})
SUBSCRIBERS: list = []


async def announce():
    for send in list(SUBSCRIBERS):
        try:
            await send()
        except Exception:  # noqa: BLE001
            SUBSCRIBERS.remove(send)


def ok(id_, result):
    return json.dumps({"id": id_, "type": "result", "success": True, "result": result})


def err(id_, code, message):
    return json.dumps({"id": id_, "type": "result", "success": False, "error": {"code": code, "message": message}})


async def test_command(msg):
    """Things a web card would do on the server, so a test can change it behind the phone's back."""
    op = msg["op"]
    if op == "add_event":
        ev = cal_logic.clean_event(msg["event"])
        S["calendar"].data["events"].append(ev)
        await S["calendar"].async_save()
    elif op == "edit_event":
        old = next(e for e in S["calendar"].data["events"] if e["title"] == msg["title"])
        old.update(cal_logic.clean_event(msg["event"], existing=old))
        await S["calendar"].async_save()
    elif op == "delete_event":
        S["calendar"].data["events"] = [e for e in S["calendar"].data["events"] if e["title"] != msg["title"]]
        await S["calendar"].async_save()
    elif op == "add_person":
        S["people"]._people.append({"id": msg["ref"], "name": msg["name"], "emoji": "🙂", "color": COLOURS[0], "role": msg.get("role", "adult"), "user_id": msg.get("user_id"),
                                    "preferred_name": "", "photo": None, "pin_salt": None, "pin_hash": None, "notify": None, "created_at": _now()})
        await S["people"].save()
    elif op == "add_chore":
        S["chores"].data["chores"].append({"id": msg["ref"], **chores_logic.clean_chore(msg["chore"], datetime.date.fromisoformat(msg["today"]))})
        await S["chores"].async_save()
    elif op == "add_routine":
        S["chores"].data["routines"].append({"id": msg["ref"], **chores_logic.clean_routine(msg["routine"])})
        await S["chores"].async_save()
    elif op == "add_state":
        STATES.append({"entity_id": msg["entity_id"], "state": "home", "attributes": msg["attributes"]})
    elif op == "add_list":
        lst = shop_models.ShoppingList(id=msg["ref"], name=msg["name"], icon=msg.get("icon", "mdi:cart"), owner_id=msg.get("owner_id"), active=not S["shopping"]._lists)
        S["shopping"]._lists[lst.id] = lst
        S["shopping"]._items[lst.id] = []
    elif op == "add_item":
        item = shop_models.Item(id=msg["ref"], list_id=msg["list_id"], name=msg["name"], category_id=msg.get("category_id", "other"), quantity=msg.get("quantity", 1), unit=msg.get("unit", "units"))
        S["shopping"]._items.setdefault(msg["list_id"], []).append(item)
    elif op == "check_item":
        for items in S["shopping"]._items.values():
            for i in items:
                if i.id == msg["ref"]:
                    i.checked = msg["checked"]
    elif op == "add_recipe":
        r = rec_models.Recipe.from_dict(msg["recipe"])
        S["recipes"]._recipes[r.id] = r
    elif op == "deposit":
        fin_logic.deposit(S["finance"].data, msg["person"], msg["account"], msg["amount"], msg.get("note", ""), _now(), "server", msg.get("kind", "deposit"), msg.get("key"))
        await S["finance"].async_save()
    elif op == "dump":
        return {name: json.loads(json.dumps(await a.get())) for name, a in BACKEND.adapters.items()} | {"events": list(EVENTS)}
    elif op == "clear_events":
        EVENTS.clear()
    elif op == "reset":
        S["people"]._people.clear()
        for tag, empty in (("chores", chores_logic.empty_data), ("calendar", cal_logic.empty_data), ("finance", fin_logic.empty_data)):
            S[tag].data = empty()
        S["shopping"]._lists.clear()
        S["shopping"]._items.clear()
        S["recipes"]._recipes.clear()
        S["recipes"]._meal_plans.clear()
        EVENTS.clear()
        STATES.clear()
    else:
        raise ValueError(f"unknown test op {op}")
    await announce()
    return {"ok": True}


async def handler(ws):
    await ws.send(json.dumps({"type": "auth_required", "ha_version": "2026.11.0"}))
    first = json.loads(await ws.recv())
    if first.get("type") != "auth" or first.get("access_token") != TOKEN:
        await ws.send(json.dumps({"type": "auth_invalid", "message": "Invalid access token or password"}))
        return
    await ws.send(json.dumps({"type": "auth_ok", "ha_version": "2026.11.0"}))
    async for raw in ws:
        msg = json.loads(raw)
        id_, kind = msg.get("id"), msg.get("type", "")
        try:
            if kind == "ping":
                await ws.send(json.dumps({"id": id_, "type": "pong"}))
            elif kind == "ksh_family_hub/households/list":
                await ws.send(ok(id_, {"households": [{"id": "h1", "name": "The Test Family"}]}))
            elif kind == "get_config":
                await ws.send(ok(id_, {"latitude": -36.8}))
            elif kind == "call_service" and msg.get("service") == "get_events":
                day = msg["service_data"]["start_date_time"][:10]
                import datetime as _dt
                later = (_dt.date.fromisoformat(day) + _dt.timedelta(days=70)).isoformat()
                after = (_dt.date.fromisoformat(day) + _dt.timedelta(days=71)).isoformat()
                await ws.send(ok(id_, {"response": {e: {"events": [{"start": later, "end": after, "summary": "Public holiday"}]} for e in msg["target"]["entity_id"]}}))
            elif kind == "get_states":
                await ws.send(ok(id_, STATES))
            elif kind == "ksh_sync/info":
                await ws.send(ok(id_, {**BACKEND.info(), "version": "fake", "now": _now()}))
            elif kind == "ksh_sync/digests":
                await ws.send(ok(id_, {"digests": await BACKEND.digests()}))
            elif kind == "ksh_sync/pull":
                await ws.send(ok(id_, {"docs": await BACKEND.pull(msg["docs"])}))
            elif kind == "ksh_sync/push":
                result = await BACKEND.push(msg["doc"], msg["data"], msg["expect"])
                for e in result.pop("events", []):
                    EVENTS.append(e)
                await ws.send(ok(id_, result))
                await announce()
            elif kind == "ksh_sync/subscribe":
                async def send(ws=ws, id_=id_):
                    await ws.send(json.dumps({"id": id_, "type": "event", "event": {"event_type": "ksh_changed"}}))
                SUBSCRIBERS.append(send)
                await ws.send(ok(id_, {"subscribed": True}))
            elif kind == "test/command":
                await ws.send(ok(id_, await test_command(msg)))
            else:
                await ws.send(err(id_, "unknown_command", f"Unknown command {kind}"))
        except core.SyncError as e:
            await ws.send(err(id_, e.code, e.message))
        except Exception as e:  # noqa: BLE001
            await ws.send(err(id_, "unknown_error", f"{type(e).__name__}: {e}"))


async def main():
    async with websockets.serve(handler, "0.0.0.0", args.port) as server:
        port = server.sockets[0].getsockname()[1]
        print(f"PORT {port}", flush=True)
        await asyncio.Future()


asyncio.run(main())
