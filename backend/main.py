import uvicorn
import os
import threading
import docker
import mimetypes
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from datetime import datetime, timedelta
import time
import pandas as pd

# 1. MIME TYPE FIX: Browser ko batane ke liye ke ye CSS hai
mimetypes.init()
mimetypes.add_type('text/css', '.css')
mimetypes.add_type('application/javascript', '.js')

# Imports
from .docker_monitor import get_metrics, list_all_containers  
from .scheduler import run_scheduler as start_scheduler 

app = FastAPI(title="Docker Analytics Dashboard")

# 2. PATH SETUP
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
frontend_path = os.path.join(BASE_DIR, "frontend")

# 3. CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 4. STARTUP SCHEDULER
@app.on_event("startup")
def startup_event():
    thread = threading.Thread(target=start_scheduler, daemon=True)
    thread.start()
    print(f"🚀 Dashboard Backend Started!")
    print(f"📂 Serving frontend from: {frontend_path}")

# 5. API ROUTES
@app.get("/containers")
def containers_endpoint():
    return list_all_containers()

@app.get("/metrics")
def metrics_endpoint():
    return get_metrics()

@app.post("/containers/{action}/{container_name}")
async def container_control(action: str, container_name: str):
    client = docker.from_env()
    try:
        container = client.containers.get(container_name)
        if action == "stop": container.stop()
        elif action == "start": container.start()
        elif action == "restart": container.restart()
        return {"status": "success"}
    except Exception as e:
        return {"status": "error", "message": str(e)}

# 6. FRONTEND SERVING (ORDER IS IMPORTANT)

# Root route pe index.html bhejo
@app.get("/")
def serve_index():
    return FileResponse(os.path.join(frontend_path, "index.html"))

# Static files mount (style.css, app.js ke liye)
app.mount("/static", StaticFiles(directory=frontend_path), name="static")

if __name__ == "__main__":
    # Anaconda/Mac ke liye 'python -m backend.main' best hai
    uvicorn.run("backend.main:app", host="127.0.0.1", port=8000, reload=True)
#================
# 7. LOGS ROUTE
#================

@app.get("/containers/logs/{container_name}")
async def get_container_logs(container_name: str, period: str = "200"):
    client = docker.from_env()
    try:
        container = client.containers.get(container_name)
        now = datetime.now()
        
        # Default parameters
        log_params = {"stdout": True, "stderr": True, "timestamps": True}

        if period == "200":
            # Sirf last 200 lines
            log_params["tail"] = 200
        else:
            # Time-based filtering (Sara data us duration ka)
            if period == "hour":
                since_time = now - timedelta(hours=1)
            elif period == "day":
                since_time = now - timedelta(days=1)
            elif period == "week":
                since_time = now - timedelta(weeks=1)
            elif period == "month":
                since_time = now - timedelta(days=30)
            
            # Convert to Unix Timestamp
            log_params["since"] = int(time.mktime(since_time.timetuple()))

        logs = container.logs(**log_params).decode('utf-8')
        
        return {
            "status": "success", 
            "logs": logs if logs else "No logs found for the selected period.",
            "container": container_name
        }
    except Exception as e:
        return {"status": "error", "message": str(e)}

@app.get("/networks")
async def get_networks():
    """
    Docker networks ki list mangwane ke liye route.
    """
    try:
        import docker
        client = docker.from_env()
        networks = client.networks.list()
        
        network_list = []
        for n in networks:
            # Har network ki details extract kar rahe hain
            network_list.append({
                "name": n.name,
                "id": n.short_id,
                "driver": n.attrs.get('Driver', 'N/A'),
                "scope": n.attrs.get('Scope', 'N/A'),
                "created": n.attrs.get('Created', 'N/A'),
                "internal": n.attrs.get('Internal', False)
            })
        return network_list
    except Exception as e:
        print(f"❌ Network API Error: {e}")
        return {"status": "error", "message": str(e)}


# @app.get("/analytics/data")
# async def get_analytics_from_csv():
#     try:
#         df = pd.read_csv("metrics.csv") 
#         last_n = df.tail(20)
        
#         return {
#             "status": "success",
#             "labels": last_n["timestamp"].tolist(),
#             "cpu": last_n["cpu_percent"].tolist(),
#             "mem": last_n["memory_percent"].tolist()
#         }
#     except Exception as e:
#         return {"status": "error", "message": str(e)}

@app.get("/analytics/data")
async def get_analytics_from_csv(container: str = "all"):
    try:
        df = pd.read_csv("metrics.csv")

        if container != "all":
            df = df[df["name"] == container]

        last_n = df.tail(20)

        return {
            "status": "success",
            "labels": last_n["timestamp"].tolist(),
            "cpu": last_n["cpu_percent"].tolist(),
            "mem": last_n["memory_percent"].tolist()
        }
    except Exception as e:
        return {"status": "error", "message": str(e)}

