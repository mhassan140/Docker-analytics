import docker
# from docker import docker
try:
    import pynvml
    pynvml.nvmlInit()
    GPU_AVAILABLE = True
except:
    GPU_AVAILABLE = False

client = docker.from_env()

def list_all_containers():
    containers = client.containers.list(all=True)
    result = []
    for c in containers:
        result.append({
            "id": c.id[:12],
            "name": c.name,
            "status": c.status,
            "image": c.image.tags
        })
    return result

def get_gpu_usage():
    if not GPU_AVAILABLE:
        return 0
    handle = pynvml.nvmlDeviceGetHandleByIndex(0)
    mem_info = pynvml.nvmlDeviceGetMemoryInfo(handle)
    return mem_info.used / 1024 / 1024  # MB

def get_metrics():
    containers = client.containers.list(all=True)
    metrics = []

    for c in containers:
        try:
            stats = c.stats(stream=False)
            mem_usage = stats.get("memory_stats", {}).get("usage", 0)
            mem_limit = stats.get("memory_stats", {}).get("limit", 1)
            mem_percent = (mem_usage / mem_limit) * 100 if mem_limit else 0

            cpu_usage = stats.get("cpu_stats", {}).get("cpu_usage", {}).get("total_usage", 0)
            cpu_percent = 0
            try:
                cpu_delta = cpu_usage - stats["precpu_stats"]["cpu_usage"]["total_usage"]
                system_delta = stats["cpu_stats"]["system_cpu_usage"] - stats["precpu_stats"]["system_cpu_usage"]
                cpu_percent = (cpu_delta / system_delta) * len(stats["cpu_stats"]["cpu_usage"]["percpu_usage"]) * 100
            except:
                cpu_percent = 0

            gpu_mb = get_gpu_usage()

            metrics.append({
                "name": c.name,
                "status": c.status,
                "cpu_percent": round(cpu_percent, 2),
                "memory_mb": round(mem_usage / (1024*1024), 2),
                "memory_percent": round(mem_percent, 2),
                "gpu_mb": round(gpu_mb, 2)
            })
        except:
            metrics.append({
                "name": c.name,
                "status": "error"
            })
    return metrics
