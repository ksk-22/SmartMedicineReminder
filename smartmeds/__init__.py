"""Local-only Flask application. Start via python -m smartmeds."""
import json
import re
import secrets
import sqlite3
from datetime import datetime
from pathlib import Path

from flask import (Flask, Response, abort, g, redirect, render_template,
                   render_template_string, request, send_from_directory, session)
from flask_login import LoginManager, UserMixin, current_user, login_required, login_user, logout_user
from werkzeug.security import check_password_hash, generate_password_hash

from .family import setup as setup_family
from .analysis import chart, insights, reply, week
from .schedule import new_schedule, recent_due, validate, zone

DOCS = Path(__file__).resolve().parents[1] / "docs"


class User(UserMixin):
    def __init__(self, uid):
        self.id = uid


def db():
    from flask import current_app
    if "db" not in g:
        g.db = sqlite3.connect(current_app.config["DATABASE"], timeout=5)
        g.db.row_factory = sqlite3.Row
    return g.db


def scan(app, instant=None):
    """Refresh per-account due queues. A concurrent edit invalidates stale work."""
    with app.app_context():
        conn = db()
        with conn:
            for row in conn.execute("SELECT id, state, rev, due FROM users").fetchall():
                state = json.loads(row["state"])
                tz = zone(state["timeZone"])
                now = instant.astimezone(tz) if instant else datetime.now(tz)
                due = json.dumps(recent_due(state, now))
                if row["due"] != due:
                    conn.execute("UPDATE users SET due=? WHERE id=? AND rev=?",
                                 (due, row["id"], row["rev"]))


def create_app(database=None):
    app = Flask(__name__)
    Path(app.instance_path).mkdir(exist_ok=True, parents=True)
    app.config.update(SECRET_KEY=secrets.token_hex(32), MAX_CONTENT_LENGTH=2_000_000,
                      DATABASE=database or str(Path(app.instance_path)/"smartmeds.sqlite"),
                      SESSION_COOKIE_SAMESITE="Strict", SESSION_COOKIE_NAME="smartmeds_local",
                      TRUSTED_HOSTS=["127.0.0.1", "localhost"])
    login = LoginManager(app)
    login.login_view = "signin"

    @app.teardown_appcontext
    def close(error):
        conn = g.pop("db", None)
        if conn:
            conn.close()

    with app.app_context():
        with db() as conn:
            conn.execute("""CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL,
                password TEXT NOT NULL, state TEXT NOT NULL,
                rev INTEGER DEFAULT 0, due TEXT DEFAULT '{}')""")

    setup_family(app, db)

    @login.user_loader
    def user(uid):
        row = db().execute("SELECT id FROM users WHERE id=?", (uid,)).fetchone()
        return User(row["id"]) if row else None

    @app.before_request
    def csrf():
        if request.method not in ("GET", "HEAD", "OPTIONS"):
            token = request.headers.get("X-CSRF-Token") or request.form.get("token")
            if not token or token != session.get("token"):
                abort(403)

    @app.after_request
    def headers(response):
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
            "script-src 'self' https://cdn.jsdelivr.net 'wasm-unsafe-eval'; worker-src 'self' blob:; "
            "connect-src 'self' https://cdn.jsdelivr.net; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
        return response

    @app.route("/login", methods=["GET", "POST"])
    def signin():
        if current_user.is_authenticated:
            return redirect("/")
        error = ""
        if request.method == "POST":
            name = request.form.get("username", "").strip().lower()
            password = request.form.get("password", "")
            if not re.fullmatch("[a-z0-9_-]{3,32}", name) or not 10 <= len(password) <= 128:
                error = "Use a valid username and a password of 10–128 characters."
            elif request.form.get("mode") == "register":
                try:
                    state = new_schedule(name, request.form.get("zone", "UTC"), "sample" in request.form)
                    with db() as conn:
                        uid = conn.execute("INSERT INTO users(username,password,state) VALUES(?,?,?)",
                                           (name, generate_password_hash(password), json.dumps(state))).lastrowid
                except sqlite3.IntegrityError:
                    error = "That username is unavailable."
                except ValueError:
                    error = "Unsupported time zone. Check your device settings."
            else:
                row = db().execute("SELECT * FROM users WHERE username=?", (name,)).fetchone()
                if not row or not check_password_hash(row["password"], password):
                    error = "Check your username and password."
                else:
                    uid = row["id"]
            if not error:
                session.clear()
                login_user(User(uid))
                session["token"] = secrets.token_urlsafe()
                return redirect("/")
        return render_template("login.html", error=error,
                               token=session.setdefault("token", secrets.token_urlsafe()))

    @app.post("/logout")
    @login_required
    def signout():
        logout_user()
        session.clear()
        return "", 204

    def snapshot():
        return db().execute("SELECT state, rev, due FROM users WHERE id=?", (current_user.id,)).fetchone()

    @app.get("/")
    @login_required
    def home():
        row = snapshot()
        boot = dict(state=json.loads(row["state"]), revision=row["rev"], uid=current_user.id,
                    token=session["token"])
        html = (DOCS/"index.html").read_text(encoding="utf8")
        start = html.index('<script defer src="firebase-config.js">')
        end = html.index('<script defer src="features.js">')
        return render_template_string(html[:start] + """
<link rel="stylesheet" href="/static/local.css">
<script type="application/json" id="boot">{{ boot|tojson }}</script>
<script defer src="/static/local.js"></script>
""" + html[end:], boot=boot)

    @app.get("/<asset>")
    def shared(asset):
        if asset not in {"family.js", "assistant.js", "mobile.js", "mobile.css", "icon-192.png", "features.js", "weekly.js", "app.js", "style.css", "mark.svg", "bottle.svg",
                         "DMSans_400Regular.ttf", "DMSans_700Bold.ttf"}:
            abort(404)
        return send_from_directory(DOCS, asset)

    @app.put("/api/state")
    @login_required
    def update():
        body = request.get_json()
        if not isinstance(body, dict) or type(body.get("revision")) is not int:
            abort(400)
        state = body.get("state")
        try:
            validate(state)
        except (TypeError, ValueError, KeyError, OverflowError):
            abort(400)
        revision = body["revision"]
        with db() as conn:
            changed = conn.execute("""UPDATE users SET state=?, rev=rev+1, due='{}'
                WHERE id=? AND rev=?""", (json.dumps(state), current_user.id, revision))
            if changed.rowcount != 1:
                abort(409)
        return dict(revision=revision+1)

    @app.get("/api/due")
    @login_required
    def due():
        row = snapshot()
        return dict(revision=row["rev"], due=json.loads(row["due"]), uid=current_user.id)

    def context():
        state = json.loads(snapshot()["state"])
        return state, datetime.now(zone(state["timeZone"]))

    @app.get("/api/insights")
    @login_required
    def report():
        return insights(*context())

    @app.get("/api/week.png")
    @login_required
    def plot():
        return Response(chart(week(*context())), mimetype="image/png")

    @app.post("/api/ask")
    @login_required
    def ask():
        body = request.get_json()
        msg = body.get("message") if isinstance(body, dict) else None
        if not isinstance(msg, str) or not 1 <= len(msg.strip()) <= 160:
            abort(400)
        return reply(*context(), msg)

    return app
