from apscheduler.schedulers.background import BackgroundScheduler
from . import create_app, scan

app = create_app()
worker = BackgroundScheduler()
worker.add_job(scan, "interval", seconds=15, args=[app], max_instances=1, coalesce=True)
scan(app)
worker.start()
try:
    app.run(host="127.0.0.1", port=5000, use_reloader=False)
finally:
    worker.shutdown()
