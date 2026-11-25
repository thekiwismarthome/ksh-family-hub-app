"""Records what the Home Assistant integration's finance rules (family_finance/logic.py) do for a scripted scenario, so the
app's TypeScript port can be held to exactly the same answers (tests/finance-golden.test.ts replays tests/golden/finance.json).

Usage: python3 tools/gen_golden_finance.py [path to ksh-family-hub/custom_components/ksh_family_hub/family_finance/logic.py]
"""
import copy, importlib.util, json, sys

path = sys.argv[1] if len(sys.argv) > 1 else "../ksh-family-hub/custom_components/ksh_family_hub/family_finance/logic.py"
spec = importlib.util.spec_from_file_location("finance_logic", path)
logic = importlib.util.module_from_spec(spec)
spec.loader.exec_module(logic)

counter = {"n": 0}
def fake_id():
    counter["n"] += 1
    return f"tx{counter['n']:04d}"
logic.new_id = fake_id

NOW = "2026-11-25T08:00:00+00:00"

def run(data, op):
    k = op["op"]
    now = op.get("now", NOW)
    if k == "deposit":
        return logic.deposit(data, op["person"], op["account"], op["amount"], op.get("note", ""), now, op.get("by", "p_adult"), op.get("kind", "deposit"), op.get("key"), op.get("emoji", ""))
    if k == "spend":
        return logic.spend(data, op["person"], op["parts"], op.get("note", ""), now, op.get("by", "p_adult"), op.get("emoji", "🛍️"))
    if k == "transfer":
        return logic.transfer(data, op["person"], op["src"], op["dst"], op["amount"], now, op.get("by", "p_adult"))
    if k == "void":
        if op.get("first_of"):
            ident = next((t["id"] for t in data["transactions"] if t["person_id"] == op["first_of"]), "missing")
        else:
            ident = op["tx_id"] if op.get("tx_id") else data["transactions"][op["nth"]]["id"] if op["nth"] < len(data["transactions"]) else "missing"
        return {"voided": logic.void(data, ident)}
    if k == "balances": return logic.balances(data)
    if k == "balance_of": return logic.balance_of(data, op["person"])
    if k == "visible":
        ids = set(op["people"]) if op.get("people") is not None else None
        return logic.visible(data, ids, op.get("limit", 300))
    if k == "prune": logic.prune(data, op["keep"]); return {"ok": True}
    raise SystemExit(f"unknown op {k}")

OPS = [
    {"op": "deposit", "person": "mia", "account": "cash", "amount": 500, "note": "Birthday"},
    {"op": "deposit", "person": "mia", "account": "bank", "amount": 2000},
    {"op": "deposit", "person": "leo", "account": "cash", "amount": 150, "note": "  Tooth fairy  "},
    {"op": "deposit", "person": "mia", "account": "bank", "amount": 1000, "kind": "pocket", "key": "pocket:mia:2026-11-16", "emoji": "💸"},
    {"op": "deposit", "person": "mia", "account": "bank", "amount": 1000, "kind": "pocket", "key": "pocket:mia:2026-11-16"},
    {"op": "deposit", "person": "mia", "account": "bank", "amount": 800, "kind": "pocket", "key": "pocket:mia:2026-11-23", "note": ""},
    {"op": "deposit", "person": "leo", "account": "cash", "amount": "250", "note": "x" * 120},
    # mistakes
    {"op": "deposit", "person": "mia", "account": "gold", "amount": 100},
    {"op": "deposit", "person": "mia", "account": "cash", "amount": 0},
    {"op": "deposit", "person": "mia", "account": "cash", "amount": -5},
    {"op": "deposit", "person": "mia", "account": "cash", "amount": 10_000_001},
    {"op": "deposit", "person": "mia", "account": "cash", "amount": "4.50"},
    {"op": "deposit", "person": "mia", "account": "cash", "amount": "lots"},
    {"op": "deposit", "person": "mia", "account": "cash", "amount": None},
    {"op": "deposit", "person": "mia", "account": "cash", "amount": 7.9},
    # spending
    {"op": "spend", "person": "mia", "parts": {"cash": 300}, "note": "Sweets"},
    {"op": "spend", "person": "mia", "parts": {"cash": 100, "bank": 500}, "note": "Book", "emoji": "📖"},
    {"op": "spend", "person": "mia", "parts": {"bank": 100}, "note": "   "},
    {"op": "spend", "person": "mia", "parts": {}, "note": "Nothing"},
    {"op": "spend", "person": "mia", "parts": {"cash": 100000}, "note": "Too much cash"},
    {"op": "spend", "person": "mia", "parts": {"bank": 100000}, "note": "Too much bank"},
    {"op": "spend", "person": "nobody", "parts": {"cash": 1}, "note": "Ghost"},
    {"op": "spend", "person": "leo", "parts": {"cash": 400}, "note": "Toy"},
    {"op": "spend", "person": "leo", "parts": {"cash": 399}, "note": "Toy", "emoji": ""},
    # transfers
    {"op": "transfer", "person": "mia", "src": "bank", "dst": "cash", "amount": 1000},
    {"op": "transfer", "person": "mia", "src": "cash", "dst": "cash", "amount": 1},
    {"op": "transfer", "person": "mia", "src": "cash", "dst": "purse", "amount": 1},
    {"op": "transfer", "person": "mia", "src": "cash", "dst": "bank", "amount": 0},
    {"op": "transfer", "person": "mia", "src": "cash", "dst": "bank", "amount": 99999},
    {"op": "balances"},
    {"op": "balance_of", "person": "mia"},
    {"op": "balance_of", "person": "stranger"},
    # cancelling
    {"op": "void", "nth": 0},
    {"op": "void", "nth": 0},
    {"op": "void", "nth": 99},
    {"op": "void", "nth": 15},
    {"op": "balances"},
    {"op": "visible"},
    {"op": "visible", "people": ["mia"], "limit": 3},
    {"op": "visible", "people": []},
    {"op": "deposit", "person": "zed", "account": "cash", "amount": 1000, "note": "Gift"},
    {"op": "deposit", "person": "zed", "account": "bank", "amount": 300},
    {"op": "spend", "person": "zed", "parts": {"cash": 600, "bank": 100}, "note": "Game"},
    {"op": "void", "first_of": "zed"},
    {"op": "balance_of", "person": "zed"},
    {"op": "void", "first_of": "nobody-at-all"},
    {"op": "prune", "keep": 5},
    {"op": "visible"},
    {"op": "balances"},
]

data = logic.empty_data()
steps = []
for op in OPS:
    step = {"op": op}
    try:
        step["result"] = copy.deepcopy(run(data, copy.deepcopy(op)))
    except logic.FinanceError as err:
        step["error"] = {"code": err.code, "message": err.message}
    step["data"] = copy.deepcopy(data)
    steps.append(step)

errors = sum(1 for s in steps if "error" in s)
with open("tests/golden/finance.json", "w", encoding="utf8") as fh:
    json.dump({"steps": steps}, fh, ensure_ascii=False, separators=(",", ":"), default=str)
print(f"{len(steps)} steps, {errors} of them mistakes the rules refuse")
