// Match backend: uvicorn in main.py uses port 8001. Override with ?api=http://host:port
const BACKEND_URL = (() => {
    const q = new URLSearchParams(window.location.search).get('api');
    if (q) return q.replace(/\/$/, '');
    return 'http://127.0.0.1:8001';
})();
const urlParams = new URLSearchParams(window.location.search);
const targetLat = parseFloat(urlParams.get('lat')) || 0;
const targetLon = parseFloat(urlParams.get('lon')) || 0;

// UI Elements
const locCoords = document.getElementById('loc-coords');
const locName = document.getElementById('loc-name');
const predBadge = document.getElementById('prediction-badge');
const wCloud = document.getElementById('w-cloud');
const wTemp = document.getElementById('w-temp');
const wHum = document.getElementById('w-humidity');

const currentDateEl = document.getElementById('current-date');
const currentTimeEl = document.getElementById('current-time');
const bestDateEl = document.getElementById('best-date');
const bestTimeEl = document.getElementById('best-time');
const successText = document.getElementById('success-text');
const successProgress = document.getElementById('success-progress');
const photoDirection = document.getElementById('photo-direction');
const photoSettings = document.getElementById('photo-settings');
const expList = document.getElementById('explanation-list');

const loadingOverlay = document.getElementById('loading-overlay');
const toastContainer = document.getElementById('toast-container');
const statusIndicator = document.getElementById('status-indicator');

function setBackendStatus(connected, message) {
    if (!statusIndicator) return;
    statusIndicator.textContent = message;
    statusIndicator.className = 'value ' + (connected ? 'text-green' : 'text-red');
}

// Live Clock
function updateClock() {
    const now = new Date();
    if(currentDateEl) currentDateEl.textContent = now.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    if(currentTimeEl) currentTimeEl.textContent = now.toLocaleTimeString('en-US');
}
setInterval(updateClock, 1000);
updateClock();

// Init Map
const mapContainer = document.getElementById('dashboard-map');
const map = L.map(mapContainer).setView([targetLat, targetLon], 8);

L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> contributors',
    maxZoom: 19
}).addTo(map);

// Add custom marker
const customIcon = L.divIcon({
    className: 'custom-leaflet-marker',
    html: '<div style="width:20px;height:20px;border-radius:50%;background:rgba(255,255,255,0.8);border:2px solid #4facfe;box-shadow:0 0 15px #4facfe;animation: pulse 1s infinite; margin-top: -10px; margin-left: -10px;"></div>',
    iconSize: [0, 0]
});
let currentMarker = L.marker([targetLat, targetLon], { icon: customIcon }).addTo(map);

window.addEventListener('resize', () => {
    map.invalidateSize();
});
setTimeout(() => map.invalidateSize(), 500);

// Global variable for heat layer
window.heatLayer = null;

async function fetchDashboardData() {
    try {
        loadingOverlay.classList.remove('hidden');
        setBackendStatus(false, 'Connecting…');

        const healthRes = await fetch(`${BACKEND_URL}/health`, { method: 'GET' });
        if (!healthRes.ok) throw new Error(`Backend unreachable (${healthRes.status})`);

        // Fetch predict
        const predictRes = await fetch(`${BACKEND_URL}/predict?lat=${targetLat.toFixed(2)}&lon=${targetLon.toFixed(2)}`);
        if (!predictRes.ok) throw new Error('Prediction API Error');
        const predictData = await predictRes.json();

        // Update Location Details
        locCoords.textContent = `${targetLat > 0 ? targetLat.toFixed(2)+'°N' : Math.abs(targetLat).toFixed(2)+'°S'}, ${targetLon > 0 ? targetLon.toFixed(2)+'°E' : Math.abs(targetLon).toFixed(2)+'°W'}`;

        // Reverse Geocoding
        try {
            const geoRes = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${targetLat}&longitude=${targetLon}&localityLanguage=en`);
            const geoData = await geoRes.json();
            let locationText = geoData.city || geoData.locality || geoData.principalSubdivision;
            if (locationText && geoData.countryName) {
                locationText += `, ${geoData.countryName}`;
            } else if (!locationText && geoData.countryName) {
                locationText = geoData.countryName;
            } else if (!locationText) {
                locationText = 'Uncharted Territory (Ocean/Remote)';
            }
            locName.textContent = locationText;
        } catch (e) {
            locName.textContent = 'Location Unknown';
        }

        if(wCloud) wCloud.textContent = `${predictData.weather.cloud_cover}%`;
        if(wTemp) wTemp.textContent = `${predictData.weather.temperature}°C`;
        if(wHum) wHum.textContent = `${predictData.weather.humidity}%`;
        
        if(predBadge) {
            predBadge.textContent = predictData.prediction;
            predBadge.className = 'badge';
            if (predictData.prediction_value === 2) {
                predBadge.classList.add('high');
            } else if (predictData.prediction_value === 1) {
                predBadge.classList.add('med');
            } else {
                predBadge.classList.add('low');
            }
        }

        // New UI Fields
        if (bestDateEl) bestDateEl.textContent = predictData.best_date;
        if (bestTimeEl) bestTimeEl.textContent = predictData.best_viewing_time;
        
        if (successText && successProgress && predictData.photography) {
            const pct = predictData.photography.success_percentage;
            successText.textContent = `${pct}%`;
            successProgress.setAttribute('stroke-dasharray', `${pct}, 100`);
            photoDirection.textContent = predictData.photography.best_direction;
            photoSettings.textContent = predictData.photography.camera_settings;
        }

        if (expList && predictData.explanation) {
            expList.innerHTML = '<ul>' + predictData.explanation.map(e => `<li>${e}</li>`).join('') + '</ul>';
        }

        // Fetch Heatmap (non-fatal: prediction/weather still useful if this fails)
        try {
            const heatmapRes = await fetch(`${BACKEND_URL}/heatmap?lat=${targetLat.toFixed(2)}&lon=${targetLon.toFixed(2)}`);
            if (!heatmapRes.ok) throw new Error('Heatmap API error');
            const heatmapData = await heatmapRes.json();

            const heatPoints = heatmapData.heatmap.map(d => [d.lat, d.lng, d.weight]);
            if (window.heatLayer) {
                map.removeLayer(window.heatLayer);
            }
            window.heatLayer = L.heatLayer(heatPoints, {
                radius: 40,
                blur: 25,
                maxZoom: 10,
                max: 1.0,
                gradient: {
                    0.2: 'red',
                    0.6: 'yellow',
                    1.0: 'lime'
                }
            }).addTo(map);
        } catch (heatErr) {
            console.warn(heatErr);
            showToast('Heatmap unavailable: ' + heatErr.message);
        }

        map.setView([targetLat, targetLon], 8);
        currentMarker.setLatLng([targetLat, targetLon]);

        setBackendStatus(true, 'Connected');
    } catch (err) {
        console.error(err);
        setBackendStatus(false, 'Offline');
        showToast('Error syncing with backend: ' + err.message);
    } finally {
        if(loadingOverlay) loadingOverlay.classList.add('hidden');
    }
}

function showToast(message) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerHTML = `<span style="font-size: 1.2rem;">✨</span> <span>${message}</span>`;
    toastContainer.appendChild(toast);
    setTimeout(() => {
        toast.classList.add('fade-out');
        setTimeout(() => toast.remove(), 400);
    }, 4000);
}

// Ensure CSS pulse animation
if (!document.getElementById('pulse-style')) {
    const style = document.createElement('style');
    style.id = 'pulse-style';
    style.innerHTML = `
        @keyframes pulse {
            0% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(79, 172, 254, 0.7); }
            70% { transform: scale(1); box-shadow: 0 0 0 10px rgba(79, 172, 254, 0); }
            100% { transform: scale(0.95); box-shadow: 0 0 0 0 rgba(79, 172, 254, 0); }
        }
    `;
    document.head.appendChild(style);
}

// Initial fetch
fetchDashboardData();

// Auto-refresh every 60s
setInterval(fetchDashboardData, 60000);
