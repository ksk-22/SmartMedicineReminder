"""Per-account descriptive statistics, exploratory risk model and intent matching."""
from datetime import timedelta
from io import BytesIO
from math import cos, sin, tau
from threading import Lock

from matplotlib.figure import Figure
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression

from .schedule import rows

plot_lock = Lock()


def week(data, now):
    result = []
    for offset in range(6, -1, -1):
        day = now.date() - timedelta(days=offset)
        states = [s for due, _, _, s in rows(data, day)
                  if s != "Unlogged" or due.timestamp() <= now.timestamp()]
        result.append(dict(day=day.isoformat(), total=len(states),
                           taken=states.count("Taken"), skipped=states.count("Skipped")))
    return result


def summary(days):
    n = sum(d["total"] for d in days)
    t = sum(d["taken"] for d in days)
    s = sum(d["skipped"] for d in days)
    if not n:
        return "No doses due or logged in the last seven days."
    return f"{t} of {n} marked taken ({t/n:.0%}) · {s} skipped · {n-t-s} unlogged"


def chart(days):
    with plot_lock:
        fig = Figure(figsize=(8, 4), layout="constrained")
        ax = fig.subplots()
        x = range(7)
        taken = [d["taken"] for d in days]
        logged = [d["taken"]+d["skipped"] for d in days]
        ax.bar(x, taken, color="#315ff4", label="Taken")
        ax.bar(x, [d["skipped"] for d in days], bottom=taken, color="#dc7853", label="Skipped")
        ax.bar(x, [d["total"]-n for d, n in zip(days, logged)], bottom=logged,
               color="#c9d1e2", label="Unlogged")
        ax.set_xticks(list(x), [d["day"][5:] for d in days])
        ax.yaxis.get_major_locator().set_params(integer=True)
        ax.set_ylim(0, max(1, max(d["total"] for d in days))*1.35)
        ax.spines[["top", "right"]].set_visible(False)
        ax.legend(ncols=3, loc="upper left", frameon=False)
        ax.set_title("SmartMeds   /   "+days[0]["day"]+" to "+days[-1]["day"], loc="left", pad=14)
        ax.set_xlabel(summary(days), labelpad=10)
        buf = BytesIO()
        fig.savefig(buf, format="png", dpi=140)
        return buf.getvalue()


def features(dt):
    phase = tau*(dt.hour*60+dt.minute)/1440
    return [sin(phase), cos(phase), int(dt.weekday() >= 5)]


def insights(data, now):
    # Only completed days enter training. No label is inferred for an absent log.
    history = [r for i in range(56, 0, -1)
               for r in rows(data, now.date()-timedelta(days=i)) if r[3] != "Unlogged"]
    counts = {}
    for dt, _, _, status in history:
        group = "Before noon" if dt.hour < 12 else "Noon onward"
        pair = counts.setdefault(group, [0, 0])
        pair[0] += status == "Taken"
        pair[1] += 1
    info = dict(summary=summary(week(data, now)), patterns=counts)
    labels = [int(r[3] == "Skipped") for r in history]
    upcoming = [r for i in (0, 1) for r in rows(data, now.date()+timedelta(days=i))
                if r[3] == "Unlogged" and r[0].timestamp() > now.timestamp()]
    if not upcoming:
        info["estimate"] = "No upcoming dose today or tomorrow."
    elif len(labels) < 20 or min(labels.count(0), labels.count(1)) < 3:
        info["estimate"] = ("Estimate unavailable. Log 20 doses over the previous 56 days, "
                            "including at least three of each outcome.")
    else:
        dt, _, med, _ = upcoming[0]
        model = LogisticRegression().fit([features(r[0]) for r in history], labels)
        score = model.predict_proba([features(dt)])[0, 1]
        info["estimate"] = (f"{med['name']} · {dt:%d %b, %H:%M} · Estimated chance of a "
                            f"Skipped log: {score:.0%} based on {len(labels)} logged doses.")
    return info


EXAMPLES = {
    "next": ["next dose", "what is due", "upcoming reminder", "when is my next medicine"],
    "weekly": ["weekly report", "my progress", "adherence", "how many did I take", "show my week"],
    "add": ["add a reminder", "new medicine", "create reminder", "schedule a dose"],
    "list": ["list medicines", "my schedule", "show all reminders", "manage medicines"],
}
pairs = [(label, phrase) for label, phrases in EXAMPLES.items() for phrase in phrases]
vectorizer = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5))
examples = vectorizer.fit_transform(phrase for _, phrase in pairs)


def reply(data, now, message):
    scores = (examples @ vectorizer.transform([message]).T).toarray().ravel()
    intent = pairs[scores.argmax()][0]
    if scores.max() < .47:
        return dict(text="Try: next dose, weekly report, add a reminder, or list medicines.")
    if intent == "weekly":
        return dict(text=summary(week(data, now)))
    if intent == "add":
        return dict(text="Enter the details and confirm in the reminder form.", action="add")
    if intent == "list":
        return dict(text=f"{len(data['meds'])} saved medicines. Open the list to edit reminders.",
                    action="medicines")
    pending = [r for r in rows(data, now.date()) if r[3] == "Unlogged"]
    if pending:
        dt, _, med, _ = pending[0]
        return dict(text=f"First pending today: {med['name']} at {dt:%H:%M}.")
    return dict(text="No pending reminders today.")
