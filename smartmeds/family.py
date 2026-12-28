"""Opt-in links between local accounts. Never return another account's raw log."""
import json
import time
from datetime import datetime, timedelta

from flask import abort, request
from flask_login import current_user, login_required

from .analysis import week, summary
from .schedule import rows, zone

GRACE = 30 * 60 * 1000


def events(state, now, since):
    recent = []
    cutoff = int(now.timestamp()*1000)
    for offset in (-1, 0, 1):
        for due, key, _, status in rows(state, now.date()+timedelta(days=offset)):
            stamp = int(due.timestamp()*1000)
            if status == "Unlogged":
                if stamp < since:
                    continue
                at, value = stamp+GRACE, 4
            else:
                at = state["logs"][key]["at"]
                delta = at-stamp
                value = 3 if status == "Skipped" else 1 if delta > GRACE else 2 if delta < -GRACE else 0
            if at >= since and cutoff-86400000 < at <= cutoff:
                recent.append(dict(at=at, state=value))
    return recent


def setup(app, db):
    with app.app_context(), db() as conn:
        conn.execute("""CREATE TABLE IF NOT EXISTS family (
            id INTEGER PRIMARY KEY AUTOINCREMENT, owner INTEGER NOT NULL, member INTEGER NOT NULL,
            since INTEGER DEFAULT 0, alerts INTEGER NOT NULL, reports INTEGER NOT NULL,
            UNIQUE(owner,member), CHECK(owner<>member), CHECK(alerts OR reports))""")

    @app.route("/api/family", methods=["GET", "POST"])
    @login_required
    def relationships():
        uid = int(current_user.id)
        conn = db()
        now_ms = int(time.time()*1000)
        if request.method == "POST":
            body = request.get_json()
            if not isinstance(body, dict):
                abort(400)
            cmd = body.get("verb")
            if cmd in ("invite", "permissions"):
                a, r = body.get("alerts"), body.get("reports")
                if type(a) is not bool or type(r) is not bool or not (a or r):
                    abort(400)
            link_id = body.get("id")
            if cmd != "invite" and (not isinstance(link_id, str) or not link_id.isdigit()):
                abort(400)
            with conn:
                if cmd == "invite":
                    target = body.get("target")
                    if not isinstance(target, str):
                        abort(400)
                    result = conn.execute("""INSERT OR IGNORE INTO family(owner,member,alerts,reports)
                        SELECT ?,id,?,? FROM users WHERE username=? AND id<>?""",
                                          (uid,a,r,target.strip().lower(),uid))
                elif cmd == "permissions":
                    result = conn.execute("UPDATE family SET alerts=?,reports=? WHERE id=? AND owner=?",
                                          (a,r,link_id,uid))
                elif cmd == "accept":
                    result = conn.execute("UPDATE family SET since=? WHERE id=? AND member=? AND since=0",
                                          (now_ms,link_id,uid))
                elif cmd == "remove":
                    result = conn.execute("DELETE FROM family WHERE id=? AND (owner=? OR member=?)",
                                          (link_id,uid,uid))
                else:
                    abort(400)
                if result.rowcount != 1:
                    abort(400)
        result = []
        records = conn.execute("""SELECT f.*,a.username AS sender,b.username AS target,a.state AS state
            FROM family f JOIN users a ON a.id=f.owner JOIN users b ON b.id=f.member
            WHERE f.owner=? OR f.member=?""",(uid,uid))
        for item in records:
            link = dict(id=str(item["id"]), mine=item["owner"]==uid, sender=item["sender"],
                        target=item["target"], since=item["since"], alerts=bool(item["alerts"]),
                        reports=bool(item["reports"]), summary="", events=[])
            if not link["mine"] and link["since"]:
                state = json.loads(item["state"])
                now = datetime.now(zone(state["timeZone"]))
                if link["reports"]:
                    days = week(state, now)
                    link["summary"] = days[0]["day"]+" – "+days[-1]["day"]+" · "+summary(days)
                if link["alerts"]:
                    link["events"] = events(state,now,link["since"])
                link["updatedAt"] = now_ms
            result.append(link)
        return dict(uid=uid,links=result)
