# Global Meteor Visibility Predictor

A small web app: pick a location on a 3D globe to see meteor visibility and live weather-style data. The frontend is static HTML/JS; the backend is a FastAPI (Python) API.

## Requirements

- **Python 3** and `pip`
- Internet access (for the Open-Meteo weather API)

## How to run

### 1. Backend (required — port 8001)

Open a terminal:

```powershell
cd path\to\globe\backend
pip install -r requirements.txt
python main.py
```

The server listens at **`http://127.0.0.1:8001`**. Verify: open [http://127.0.0.1:8001/health](http://127.0.0.1:8001/health) — you should see `{"status":"ok"}`.

### 2. Frontend

Open a **second** terminal:

```powershell
cd path\to\globe\frontend
python -m http.server 8080
```

Or with Node:

```powershell
npx --yes serve -p 8080
```

In your browser go to: **http://127.0.0.1:8080**

> **Note:** Do not open `index.html` directly via `file://`. Always serve the `frontend` folder with a local HTTP server so API calls and assets behave correctly.

### 3. Using the app

1. On the home page you should see the globe — click anywhere on it.
2. The dashboard opens (latitude/longitude are passed in the URL) and loads data from the backend.
3. If the header shows **Connected**, the frontend and backend are in sync.

## Custom API URL

If the backend runs on another host or port, add the `api` query parameter (no trailing slash):

```
http://127.0.0.1:8080/dashboard.html?lat=28.61&lon=77.20&api=http://127.0.0.1:8001
```

## Troubleshooting

| Issue | What to try |
|--------|-------------|
| Dashboard shows “Offline” or errors | Make sure the backend is running first; open `/health` in the browser. |
| Globe or data does not load | Serve the frontend over `http://localhost:...`, not `file://`. |
| `pip install` fails | Use the same Python interpreter you use to run `python main.py`. |

## Project layout

- `frontend/` — `index.html`, `dashboard.html`, CSS/JS  
- `backend/` — `main.py` (FastAPI), `requirements.txt`
