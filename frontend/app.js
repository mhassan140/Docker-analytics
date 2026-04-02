const API_BASE_URL = "http://localhost:8000";
let allContainers = [];
let activeLogContainer = ""; 
let currentLogsRaw = ""; 

// --- 1. TABS SYSTEM LOGIC ---
function initTabs() {
    const tabs = document.querySelectorAll('#tab-nav button');
    const panels = document.querySelectorAll('.tab-panel');

    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            const target = tab.getAttribute('data-tab');

            // Button Active State
            tabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');

            // Panel Show/Hide
            panels.forEach(p => {
                p.style.display = (p.id === `${target}-section`) ? 'block' : 'none';
            });

            // Trigger data fetch based on tab
            if (target === 'containers') fetchData();
            if (target === 'network') fetchNetworkData();
            // Analytics and Global Logs can be added here later
            if (target === 'analytics') {
                setTimeout(() => {
                    if (!cpuChart) initCharts(); // Chart banao agar nahi bana
                    populateAnalyticsDropdown(); // Dropdown mein containers bharo
                    updateAnalytics();           // Foran data load karo
                }, 100);
            }
        });
    });
}

async function fetchData(showLoader = false) {
    const spinner = document.getElementById("loading-spinner");
    
    try {
        // Sirf tab dikhao jab zaroorat ho (e.g., Manual Refresh)
        if (showLoader && spinner) {
            spinner.style.display = "flex"; // 'block' ki jagah 'flex' behtar hai center karne ke liye
        }

        // const res = await fetch("http://127.0.0.1:8000/metrics");
        const res = await fetch(`${API_BASE_URL}/metrics`);
        allContainers = await res.json();

        applyFiltersAndRender();

    } catch (err) {
        console.error("Fetch Error:", err);
    } finally {
        // Hamesha hide karo jab fetch khatam ho jaye
        if (spinner) spinner.style.display = "none";
    }
}

const containerMap = new Map();

function updateContainers(containers) {
    const grid = document.getElementById("container-body");
    if (!grid) return;

    const currentNames = new Set();

    containers.forEach(c => {
        currentNames.add(c.name);

        if (containerMap.has(c.name)) {
            // update existing card
            const card = containerMap.get(c.name);
            card.querySelector(".status").textContent = c.status;
            card.querySelector(".cpu").textContent = `CPU: ${c.cpu_percent ?? 0}%`;
            card.querySelector(".mem").textContent = `Memory: ${c.memory_percent ?? 0}%`;
        } else {
            // create new card
            const card = document.createElement("div");
            card.className = "container-card";
            card.innerHTML = `
                <h3>${c.name}</h3>
                <p class="status">Status: ${c.status}</p>
                <p class="cpu">CPU: ${c.cpu_percent ?? 0}%</p>
                <p class="mem">Memory: ${c.memory_percent ?? 0}%</p>
            `;
            containerMap.set(c.name, card);
            grid.appendChild(card);
        }
    });

    // Remove cards that are no longer present
    for (let [name, card] of containerMap) {
        if (!currentNames.has(name)) {
            card.remove();
            containerMap.delete(name);
        }
    }
}
// --- 3. CONTAINER CONTROLS ---
async function controlContainer(containerName, action) {
    try {
        const res = await fetch(`${API_BASE_URL}/containers/${action}/${containerName}`, {
            method: 'POST'
        });
        const result = await res.json();
        if (result.status === "success") {
            fetchData();
        } else {
            alert("Error: " + result.message);
        }
    } catch (err) {
        console.error("Control Error:", err);
    }
}

// --- 4. DASHBOARD FILTERING & RENDERING ---
function applyFiltersAndRender() {
    const searchVal = document.getElementById("search-input").value.toLowerCase();
    const statusVal = document.getElementById("status-filter").value.toLowerCase();
    const sortVal = document.getElementById("sort-filter").value;
    const viewVal = document.getElementById("view-filter").value;

    let filtered = allContainers.filter(c => {
        const matchesSearch = c.name.toLowerCase().includes(searchVal);
        const matchesStatus = (statusVal === "all") || (c.status.toLowerCase() === statusVal);
        return matchesSearch && matchesStatus;
    });

    if (sortVal === "cpu") {
        filtered.sort((a, b) => (b.cpu_percent || 0) - (a.cpu_percent || 0));
    } else if (sortVal === "mem") {
        filtered.sort((a, b) => (b.memory_percent || 0) - (a.memory_percent || 0));
    } else {
        filtered.sort((a, b) => a.name.localeCompare(b.name));
    }

    const grid = document.getElementById("container-body");
    if (!grid) return;

    if (viewVal === "list") {
        grid.style.display = "flex";
        grid.style.flexDirection = "column";
        grid.style.gap = "15px";
    } else {
        grid.style.display = "grid";
        grid.style.gridTemplateColumns = "repeat(auto-fill, minmax(360px, 1fr))";
        grid.style.gap = "20px";
    }

    renderCards(filtered);
    updateStats(filtered);
}

function renderCards(data) {
    const containerGrid = document.getElementById("container-body");
    if (!containerGrid) return;
    
    containerGrid.innerHTML = ""; 

    data.forEach(c => {
        const cpuVal = (c.cpu_percent || 0).toFixed(1);
        const memMb = (c.memory_mb || 0).toFixed(0);
        const memPercent = (c.memory_percent || 0).toFixed(1);
        const gpuVal = (parseFloat(c.gpu_percent || 0)).toFixed(1);
        const statusColor = c.status === 'running' ? '#4ade80' : '#ff4757';
        
        const actionBtn = c.status.toLowerCase() === 'running' 
            ? `<button class="btn btn-stop" onclick="controlContainer('${c.name}', 'stop')" style="background:#ff4757; color:white; border:none; flex:1;">■ STOP</button>`
            : `<button class="btn btn-start" onclick="controlContainer('${c.name}', 'start')" style="background:#4ade80; color:white; border:none; flex:1;">▶ START</button>`;

        containerGrid.innerHTML += `
            <div class="container-card">
                <div class="card-header">
                    <div><h3>${c.name}</h3><small style="color:#8b949e;">${c.name}:latest</small></div>
                    <div style="text-align: right;"><span style="color: ${statusColor}; font-size: 11px; font-weight:bold;">● ${c.status.toUpperCase()}</span></div>
                </div>
                <div class="metric-tiles">
                    <div class="tile"><div>${cpuVal}%</div><div class="tile-label">CPU</div></div>
                    <div class="tile active"><div>${memMb} MB</div><div class="tile-label">MEMORY</div></div>
                    <div class="tile"><div>${gpuVal}%</div><div class="tile-label">GPU</div></div>
                </div>
                <div class="bar-group">
                    <div class="bar-header"><span>CPU Usage</span> <span>${cpuVal}%</span></div>
                    <div class="progress-bg"><div class="progress-fill" style="width: ${cpuVal}%"></div></div>
                </div>
                <div class="bar-group">
                    <div class="bar-header"><span>Memory Usage</span> <span>${memPercent}%</span></div>
                    <div class="progress-bg"><div class="progress-fill" style="width: ${memPercent}%; background: #00f2ff;"></div></div>
                </div>
                <div class="bar-group">
                    <div class="bar-header"><span>GPU Usage</span> <span>${gpuVal}%</span></div>
                    <div class="progress-bg"><div class="progress-fill" style="width: ${gpuVal}%; background: #a855f7;"></div></div>
                </div>
                <div class="card-actions" style="display:flex; gap:10px; margin-top:15px;">
                    <button class="btn btn-outline" onclick="showLogs('${c.name}')" style="flex:1;">📄 LOGS</button>
                    <button class="btn btn-outline" onclick="controlContainer('${c.name}', 'restart')" style="flex:1;">RESTART</button>
                    ${actionBtn}
                </div>
            </div>`;
    });
}

function updateStats(data) {
    let runningCount = 0;
    let totalCpu = 0;
    let totalMem = 0;
    let alerts = 0;

    data.forEach(c => {
        if (c.status === "running") runningCount++;

        const cpu = c.cpu_percent || 0;
        const mem = c.memory_percent || 0;

        totalCpu += cpu;
        totalMem += mem;

        // 🚨 ALERT RULES
        if (cpu > 80 || mem > 80) alerts++;
    });

    document.getElementById("total-count").innerText = data.length;
    document.getElementById("running-count").innerText = runningCount;
    document.getElementById("avg-cpu").innerText = (totalCpu / (data.length || 1)).toFixed(1) + "%";
    document.getElementById("avg-mem").innerText = (totalMem / (data.length || 1)).toFixed(1) + "%";
    document.getElementById("alert-count").innerText = alerts;
}

// --- 5. NETWORK TAB FETCHING ---
async function fetchNetworkData() {
    const netList = document.getElementById('network-list');
    if (!netList) return;
    netList.innerHTML = "<p style='color: var(--cyan);'>Fetching networks...</p>";
    
    try {
        const res = await fetch(`${API_BASE_URL}/networks`);
        const networks = await res.json();
        
        let html = `<table style="width:100%; border-collapse: collapse; margin-top:10px; color: #e6edf3;">
            <tr style="text-align:left; color:#8b949e; border-bottom:1px solid #30363d;">
                <th style="padding:12px;">Name</th><th style="padding:12px;">Driver</th><th style="padding:12px;">Scope</th>
            </tr>`;
        
        networks.forEach(n => {
            html += `<tr style="border-bottom:1px solid #21262d;">
                <td style="padding:12px; color:#58a6ff; font-weight:bold;">${n.name}</td>
                <td style="padding:12px;">${n.driver}</td>
                <td style="padding:12px;"><span style="background:#23863633; color:#3fb950; padding:2px 8px; border-radius:10px; font-size:12px;">${n.scope}</span></td>
            </tr>`;
        });
        netList.innerHTML = html + `</table>`;
    } catch (err) {
        netList.innerHTML = "<p style='color:#ff4757;'>Error loading network data.</p>";
    }
}

// --- 6. LOGS SYSTEM ---
async function showLogs(containerName, period = "200") {
    activeLogContainer = containerName;
    const modal = document.getElementById('logsModal');
    const logsDisplay = document.getElementById('logsDisplay');
    if (!modal || !logsDisplay) return;

    modal.style.display = "block";
    logsDisplay.innerHTML = `<span style="color: #58a6ff;">> Fetching logs for ${containerName}...</span>`;
    
    try {
        const response = await fetch(`${API_BASE_URL}/containers/logs/${containerName}?period=${period}`);
        const data = await response.json();
        
        if (data.status === "success") {
            currentLogsRaw = data.logs;
            logsDisplay.innerText = data.logs;
            logsDisplay.scrollTop = logsDisplay.scrollHeight;
            
            document.getElementById('downloadBtn').onclick = () => {
                const blob = new Blob([data.logs], { type: 'text/plain' });
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url; a.download = `${containerName}_logs.txt`; a.click();
            };
        } else {
            logsDisplay.innerHTML = `<span style="color: #ff4757;">ERROR: ${data.message}</span>`;
        }
    } catch (error) {
        logsDisplay.innerHTML = `<span style="color: #ff4757;">CONNECTION ERROR.</span>`;
    }
}

function applyLogsFilter() {
    const searchVal = document.getElementById("log-search").value.toLowerCase();
    const levelVal = document.getElementById("log-level-select").value.toLowerCase();
    const logsDisplay = document.getElementById("logsDisplay");

    if (!currentLogsRaw || !logsDisplay) return;

    const lines = currentLogsRaw.split('\n');
    const filtered = lines.filter(line => {
        const matchesSearch = line.toLowerCase().includes(searchVal);
        const matchesLevel = (levelVal === "all") || line.toLowerCase().includes(levelVal);
        return matchesSearch && matchesLevel;
    });

    logsDisplay.innerText = filtered.length > 0 ? filtered.join('\n') : "No matching logs found.";
}

function changeLogPeriod() {
    const period = document.getElementById('log-period-select').value;
    if (activeLogContainer) showLogs(activeLogContainer, period);
}

function closeLogs() {
    document.getElementById('logsModal').style.display = "none";
    activeLogContainer = "";
    currentLogsRaw = "";
}

async function handleManualRefresh() {
    const refreshBtn = document.getElementById("refresh-btn");
    if (!refreshBtn) return;
    refreshBtn.innerText = "REFRESHING..."; refreshBtn.disabled = true;
    try {
        await fetchData();
    } finally {
        setTimeout(() => {
            refreshBtn.innerText = "REFRESH";
            refreshBtn.disabled = false;
        }, 800);
    }
}

let cpuChart, memChart;

// 1. Chart Initialize karein (Sirf ek baar)
function initCharts() {
    const cpuCtx = document.getElementById('cpuChart')?.getContext('2d');
    const memCtx = document.getElementById('memChart')?.getContext('2d');

    if (!cpuCtx || !memCtx) return;

    const commonOptions = {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
            y: { beginAtZero: true, grid: { color: '#1f2937' }, ticks: { color: '#8b949e' } },
            x: { ticks: { color: '#8b949e', maxRotation: 45, minRotation: 45 } }
        },
        plugins: { legend: { labels: { color: '#e6edf3' } } }
    };

    cpuChart = new Chart(cpuCtx, {
        type: 'line',
        data: { labels: [], datasets: [{ label: 'Avg CPU %', data: [], borderColor: '#00f2ff', tension: 0.3, fill: true, backgroundColor: 'rgba(0, 242, 255, 0.1)' }] },
        options: commonOptions
    });

    memChart = new Chart(memCtx, {
        type: 'line',
        data: { labels: [], datasets: [{ label: 'Avg Mem %', data: [], borderColor: '#a855f7', tension: 0.3, fill: true, backgroundColor: 'rgba(168, 85, 247, 0.1)' }] },
        options: commonOptions
    });
}

// 2. CSV Data ko Chart mein bharein
async function updateAnalytics() {
    const select = document.getElementById('analytics-container-select');
    const selected = select ? select.value : "all";
    
    try {
        // API ko query parameter bhej rahe hain: ?container=my_container
        const res = await fetch(`${API_BASE_URL}/analytics/data?container=${selected}`);
        const data = await res.json();

        if (data.status === "success") {
            const shortLabels = data.labels.map(l => l.split(' ')[1] || l); // Sirf time dikhao

            cpuChart.data.labels = shortLabels;
            cpuChart.data.datasets[0].data = data.cpu;
            cpuChart.update('none');

            memChart.data.labels = shortLabels;
            memChart.data.datasets[0].data = data.mem;
            memChart.update('none');
        }
    } catch (err) {
        console.error("Analytics Refresh Error:", err);
    }
}

function populateAnalyticsDropdown() {
    const select = document.getElementById('analytics-container-select');
    if (!select) return;

    // Pehle se mojud containers ke naam (Average ke ilawa)
    const existingOptions = Array.from(select.options).map(opt => opt.value);

    allContainers.forEach(c => {
        // Agar container pehle se list mein nahi hai, toh add karein
        if (!existingOptions.includes(c.name)) {
            const opt = document.createElement('option');
            opt.value = c.name;
            opt.innerText = `📦 ${c.name}`;
            select.appendChild(opt);
        }
    });
}



// --- INITIALIZATION ---
document.addEventListener("DOMContentLoaded", () => {
    initTabs(); // Setup Tab listeners
    
    document.getElementById("search-input")?.addEventListener("input", applyFiltersAndRender);
    document.getElementById("status-filter")?.addEventListener("change", applyFiltersAndRender);
    document.getElementById("sort-filter")?.addEventListener("change", applyFiltersAndRender);
    document.getElementById("view-filter")?.addEventListener("change", applyFiltersAndRender);
    
    fetchData(); // Initial load
    setInterval(() => {
        const activeTab = document.querySelector('#tab-nav button.active').getAttribute('data-tab');
        if (activeTab === 'containers') fetchData();
        if (activeTab === 'analytics') updateAnalytics();
    }, 5000); 
});

window.onclick = (e) => { if (e.target == document.getElementById('logsModal')) closeLogs(); };