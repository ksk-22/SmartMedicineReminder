"""Shared schedule interpretation for the worker, report and assistant."""
import re
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError


def require(valid):
    if not valid:
        raise ValueError("Invalid schedule")


def zone(name):
    require(isinstance(name, str) and len(name) <= 80)
    try:
        return ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError):
        raise ValueError("Unknown time zone") from None


def new_schedule(username, timezone, sample=False):
    today = datetime.now(zone(timezone)).date()
    data = dict(name=username, meds=[], logs={}, snoozes={}, timeZone=timezone)
    if sample:
        for i, hour in enumerate(("08:00", "20:00")):
            med = dict(id=f"sample{i}", name=["Sample A", "Sample B"][i],
                       type="Tablet", dose="Demo only", notes="Fictional data",
                       time=hour, start=(today - timedelta(days=28)).isoformat(),
                       color=["blue", "rose"][i], repeat="Daily")
            data["meds"].append(med)
            for ago in range(1, 29):
                day = (today - timedelta(days=ago)).isoformat()
                when = due_time(data, day, med)
                status = "Skipped" if ago % (4 if i else 11) == 0 else "Taken"
                data["logs"][day + "_" + med["id"]] = dict(
                    day=day, med=med, at=int(when.timestamp()*1000), status=status)
    return data


def valid_day(value):
    require(isinstance(value, str) and len(value) == 10)
    d = date.fromisoformat(value)
    require(value == d.isoformat() and d.year >= 1900)


def check_med(m):
    require(isinstance(m, dict) and set(m) == {
        "id", "name", "dose", "notes", "color", "time", "start", "repeat", "type"})
    require(all(isinstance(v, str) for v in m.values()))
    require(re.fullmatch("[a-z0-9]{1,40}", m["id"]))
    require(re.fullmatch(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]", m["time"]))
    valid_day(m["start"])
    require(m["repeat"] in ("Daily", "Once"))
    require(m["type"] in ("Tablet", "Capsule", "Softgel", "Liquid", "Injection", "Other"))
    require(m["color"] in ("gold", "rose", "blue", "purple", "green", "peach"))
    require(m["name"].strip() and m["dose"].strip() and len(m["name"]) <= 54
            and len(m["dose"]) <= 42 and len(m["notes"]) <= 95)


def validate(data):
    require(isinstance(data, dict) and set(data) == {"name", "meds", "logs", "snoozes", "timeZone"})
    tz = zone(data["timeZone"])
    require(isinstance(data["name"], str) and data["name"].strip() and len(data["name"]) <= 32)
    require(isinstance(data["meds"], list) and len(data["meds"]) <= 100)
    require(isinstance(data["logs"], dict) and isinstance(data["snoozes"], dict))
    ids = set()
    for m in data["meds"]:
        check_med(m)
        require(m["id"] not in ids)
        ids.add(m["id"])
    for key, log in data["logs"].items():
        require(isinstance(log, dict) and set(log) == {"med", "status", "at", "day"})
        check_med(log["med"])
        valid_day(log["day"])
        require(key == log["day"] + "_" + log["med"]["id"])
        require(log["status"] in ("Taken", "Skipped"))
        require(type(log["at"]) is int and 0 <= log["at"] < 10**13)
    for key, ms in data["snoozes"].items():
        require(type(ms) is int and 0 < ms < 10**13)
        require(key[:11] == datetime.fromtimestamp(ms/1000, tz).date().isoformat()+"_"
                and key[11:] in ids and key not in data["logs"])


def due_time(data, day, med):
    tz = zone(data["timeZone"])
    ms = data["snoozes"].get(day + "_" + med["id"])
    if ms:
        return datetime.fromtimestamp(ms/1000, tz)
    return datetime.fromisoformat(day+"T"+med["time"]).replace(tzinfo=tz)


def rows(data, day):
    """Retain logged snapshots even when a medicine was edited or removed."""
    day = day.isoformat()
    items = []
    for med in data["meds"]:
        key = day + "_" + med["id"]
        if key in data["logs"] or day < med["start"]:
            continue
        if med["repeat"] == "Daily" or day == med["start"]:
            items.append((due_time(data, day, med), key, med, "Unlogged"))
    for key, log in data["logs"].items():
        if log["day"] == day:
            items.append((due_time(data, day, log["med"]), key, log["med"], log["status"]))
    return sorted(items)


def recent_due(data, now):
    return {key: int(due.timestamp()*1000)
            for due, key, _, status in rows(data, now.date())
            if status == "Unlogged" and 0 <= now.timestamp()-due.timestamp() < 3600}
