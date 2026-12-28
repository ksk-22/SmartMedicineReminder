from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import pytest

from smartmeds import create_app, scan
from smartmeds.analysis import insights, week
from smartmeds.schedule import new_schedule, recent_due, rows

TZ = "Asia/Kolkata"


@pytest.fixture
def app(tmp_path):
    app = create_app(str(tmp_path/"test.sqlite"))
    app.testing = True
    return app


def register(app, name="user", sample=False):
    client = app.test_client()
    client.get("/login")
    with client.session_transaction() as session:
        token = session["token"]
    form = dict(token=token, username=name, password="fictional123", mode="register", zone=TZ)
    if sample:
        form["sample"] = "on"
    assert client.post("/login", data=form).status_code == 302
    with client.session_transaction() as session:
        return client, {"X-CSRF-Token": session["token"]}


def test_accounts_and_csrf(app):
    assert app.test_client().get("/api/insights").status_code == 302
    a, ha = register(app, "first", True)
    b, hb = register(app, "second")
    assert b"Sample A" in a.get("/").data
    assert b"Sample A" not in b.get("/").data
    assert a.post("/logout", headers=hb).status_code == 403
    assert b.put("/api/state", json={}).status_code == 403
    assert a.post("/logout", headers=ha).status_code == 204
    assert a.get("/api/week.png").status_code == 302


def test_stale_write_and_validation(app):
    client, headers = register(app)
    state = new_schedule("name", TZ, True)
    payload = dict(state=state, revision=0)
    assert client.put("/api/state", headers=headers, json=payload).json["revision"] == 1
    assert client.put("/api/state", headers=headers, json=payload).status_code == 409
    payload["revision"] = 1
    state["meds"][0]["id"] = '" onclick="alert(1)'
    assert client.put("/api/state", headers=headers, json=payload).status_code == 400
    assert client.get("/api/due").json["revision"] == 1


def test_worker_isolation_snooze_and_expiry(app):
    client, headers = register(app, "demo", True)
    other, _ = register(app, "empty")
    now = datetime.now(ZoneInfo(TZ)).replace(hour=8, minute=0, second=0, microsecond=0)
    key = now.date().isoformat()+"_sample0"
    for minute, count in [(-1, 0), (0, 1), (1, 1), (60, 0)]:
        scan(app, now+timedelta(minutes=minute))
        assert len(client.get("/api/due").json["due"]) == count
        assert not other.get("/api/due").json["due"]
    state = new_schedule("demo", TZ, True)
    later = now+timedelta(minutes=10)
    state["snoozes"][key] = int(later.timestamp()*1000)
    assert not recent_due(state, now)
    assert key in recent_due(state, later)
    state["logs"][key] = dict(med=state["meds"][0], day=key[:10], at=state["snoozes"].pop(key), status="Taken")
    assert client.put("/api/state", json=dict(state=state, revision=0), headers=headers).status_code == 200
    scan(app, later)
    assert not client.get("/api/due").json["due"]


def test_report_and_model(app):
    c, _ = register(app, "charts", True)
    assert c.get("/api/week.png").data.startswith(b"\x89PNG")
    assert "56 logged doses" in c.get("/api/insights").json["estimate"]
    now = datetime.now(ZoneInfo(TZ)).replace(hour=10)
    data = new_schedule("test", TZ, True)
    assert week(data, now)[-1]["total"] == 1
    data["logs"].clear()
    assert "unavailable" in insights(data, now)["estimate"]
    assert not insights(data, now)["patterns"]
    data["meds"][0].update(repeat="Once", start=now.date().isoformat())
    assert len(rows(data, now.date()+timedelta(days=1))) == 1


def test_assistant_read_only(app):
    c, headers = register(app, "helper", True)
    for text, expect in [("next dose", "today"), ("weekly report", "taken"),
                         ("???", "Try:"), ("add a reminder", "confirm")]:
        response = c.post("/api/ask", headers=headers, json=dict(message=text))
        assert expect in response.json["text"]
    assert c.get("/api/due").json["revision"] == 0
    assert c.post("/api/ask", headers=headers, json=dict(message=" ")).status_code == 400


def test_permissioned_family(app):
    owner, ha = register(app, "parent", True)
    carer, hb = register(app, "child")
    other, hc = register(app, "outsider")
    def post(client, heads, verb, **body):
        return client.post("/api/family", headers=heads, json=dict(verb=verb, **body))
    item = post(owner, ha, "invite", target="child", alerts=True, reports=False).json["links"][0]
    key = item["id"]
    assert other.get("/api/family").json["links"] == []
    assert not carer.get("/api/family").json["links"][0]["events"]
    assert post(other, hc, "accept", id=key).status_code == 400
    assert post(owner, ha, "accept", id=key).status_code == 400
    assert post(carer, hb, "accept", id=key).status_code == 200
    assert post(carer, hb, "permissions", id=key, reports=True, alerts=True).status_code == 400
    state = new_schedule("parent", TZ, True)
    now = datetime.now(ZoneInfo(TZ))
    med = state["meds"][0]
    med["time"] = now.strftime("%H:%M")
    day = now.date().isoformat()
    state["logs"][day+"_"+med["id"]] = dict(day=day,med=med,status="Taken",at=int(now.timestamp()*1000))
    assert owner.put("/api/state", headers=ha, json=dict(state=state, revision=0)).status_code == 200
    record = carer.get("/api/family").json["links"][0]
    assert any(e["state"]==0 for e in record["events"])
    assert not record["summary"] and "Sample A" not in str(record)
    assert post(owner,ha,"permissions",id=key,alerts=False,reports=True).status_code == 200
    record = carer.get("/api/family").json["links"][0]
    assert not record["events"] and "taken" in record["summary"]
    assert post(owner,ha,"remove",id=key).status_code == 200
    assert not carer.get("/api/family").json["links"]
