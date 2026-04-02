import time
import csv
from .docker_monitor import get_metrics  # new helper function
CSV_FILE = "metrics.csv"

def run_scheduler(interval=5):
    while True:
        metrics = get_metrics()
        # Add timestamp
        for m in metrics:
            m["timestamp"] = time.strftime("%Y-%m-%d %H:%M:%S")
        # Save to CSV
        keys = metrics[0].keys() if metrics else []
        with open(CSV_FILE, "a", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=keys)
            if f.tell() == 0:
                writer.writeheader()
            writer.writerows(metrics)
        time.sleep(interval)

if __name__ == "__main__":
    run_scheduler()
