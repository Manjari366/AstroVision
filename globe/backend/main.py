import math
import random
import os
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
import httpx
from sklearn.ensemble import RandomForestClassifier
import numpy as np
import uvicorn

app = FastAPI(title="Global Meteor Visibility Predictor")

# Wildcard origin requires allow_credentials=False (browser CORS).
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health():
    return {"status": "ok"}

# 1. Train a synthetic ML model for Meteor Visibility 
# 0 = Low, 1 = Medium, 2 = High
def create_model():
    X, y = [], []
    for _ in range(1000):
        # cloud_cover (0-100), temp (-50 to 50), humidity (0-100)
        cloud = random.uniform(0, 100)
        temp = random.uniform(-20, 40)
        hum = random.uniform(0, 100)
        
        # visibility logic: low cloud cover = good. 
        # High humidity can mean haze.
        score = 0
        if cloud < 20: score += 2
        elif cloud < 50: score += 1
        
        if hum < 40: score += 1
        elif hum > 80: score -= 1
        
        if score >= 2: label = 2 # High
        elif score == 1: label = 1 # Medium
        else: label = 0 # Low
        
        X.append([cloud, temp, hum])
        y.append(label)
        
    clf = RandomForestClassifier(n_estimators=50, random_state=42)
    clf.fit(X, y)
    return clf

model = create_model()
target_map = {0: "Low", 1: "Medium", 2: "High"}

@app.get("/predict")
async def predict_visibility(lat: float, lon: float):
    # Use Open-Meteo for real-time weather
    url = f"https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}&current_weather=true&hourly=relativehumidity_2m,cloudcover"
    async with httpx.AsyncClient() as client:
        resp = await client.get(url)
        if resp.status_code != 200:
            raise HTTPException(status_code=400, detail="Weather API error")
        data = resp.json()
        
    try:
        current_temp = data["current_weather"]["temperature"]
        # get latest hour data
        cloud_cover = data["hourly"]["cloudcover"][0]
        humidity = data["hourly"]["relativehumidity_2m"][0]
        
        features = np.array([[cloud_cover, current_temp, humidity]])
        prediction_val = int(model.predict(features)[0])
        prediction_text = target_map[prediction_val]
        
        # Determine explanations
        explanations = []
        if cloud_cover < 20: explanations.append("Clear skies provide excellent visibility.")
        elif cloud_cover < 50: explanations.append("Partially cloudy skies might obscure some meteors.")
        else: explanations.append("Heavy cloud cover will significantly reduce visibility.")
            
        if humidity > 80: explanations.append("High humidity may cause atmospheric haze.")
        elif humidity < 40: explanations.append("Low humidity improves visual clarity.")

        # Static optimal times
        best_time = "02:00 AM - 04:00 AM"
        best_date = "Tonight"
        
        # Photography Assistant Calculations
        success_pct = 100 - cloud_cover - (humidity * 0.2)
        success_pct = max(0, min(100, success_pct))
        
        best_direction = random.choice(["North-East", "North", "Zenith", "East"])
        
        if prediction_val == 2:
            settings = "ISO 3200, 20s exposure, f/2.8 or wider"
        elif prediction_val == 1:
            settings = "ISO 1600, 15s exposure, f/2.8"
        else:
            settings = "Not recommended for astrophotography"
        
        return {
            "lat": lat,
            "lon": lon,
            "weather": {
                "temperature": current_temp,
                "cloud_cover": cloud_cover,
                "humidity": humidity
            },
            "prediction": prediction_text,
            "prediction_value": prediction_val,
            "best_viewing_time": best_time,
            "best_date": best_date,
            "photography": {
                "success_percentage": round(success_pct, 1),
                "best_direction": best_direction,
                "camera_settings": settings
            },
            "explanation": explanations
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

def simulate_heatmap(coords):
    # Fallback to simulated if API fails or gets rate limited
    features_list = []
    for lat, lon in coords:
        temp = 30 - abs(lat) * 0.8 + random.uniform(-5, 5)
        cloud = random.uniform(0, 100)
        hum = random.uniform(20, 100)
        features_list.append([cloud, temp, hum])
    
    features_array = np.array(features_list)
    predictions = model.predict(features_array).tolist()
    
    result = []
    for (lat_val, lon_val), pred_val in zip(coords, predictions):
        weight = 0.2
        if pred_val == 1: weight = 0.6
        elif pred_val == 2: weight = 1.0
        
        result.append({
            "lat": lat_val,
            "lng": lon_val,
            "weight": weight,
            "prediction": int(pred_val)
        })
    return {"heatmap": result}

@app.get("/heatmap")
async def get_heatmap(lat: float, lon: float):
    # Generate grid points around selected location (lat +/- 2, lon +/- 2)
    coords = []
    lats_str_list = []
    lons_str_list = []
    
    for d_lat in np.arange(-2.0, 2.1, 0.5):
        for d_lon in np.arange(-2.0, 2.1, 0.5):
            cur_lat = round(lat + d_lat, 2)
            cur_lon = round(lon + d_lon, 2)
            # Ensure within bounds
            if -90 <= cur_lat <= 90 and -180 <= cur_lon <= 180:
                coords.append((cur_lat, cur_lon))
                lats_str_list.append(str(cur_lat))
                lons_str_list.append(str(cur_lon))
    
    # Bulk fetch real-time weather from Open-Meteo
    url = f"https://api.open-meteo.com/v1/forecast?latitude={','.join(lats_str_list)}&longitude={','.join(lons_str_list)}&current_weather=true&hourly=relativehumidity_2m,cloudcover"
    
    async with httpx.AsyncClient() as client:
        try:
            resp = await client.get(url, timeout=10.0)
            if resp.status_code != 200:
                print(f"Open-meteo error: {resp.status_code}")
                return simulate_heatmap(coords)
            data = resp.json()
        except Exception as e:
            print(f"Error fetching from open-meteo: {e}")
            return simulate_heatmap(coords)
            
    features_list = []
    valid_coords = []
    
    if isinstance(data, list):
        for i, loc_data in enumerate(data):
            try:
                temp = loc_data["current_weather"]["temperature"]
                cloud = loc_data["hourly"]["cloudcover"][0]
                hum = loc_data["hourly"]["relativehumidity_2m"][0]
                features_list.append([cloud, temp, hum])
                valid_coords.append(coords[i])
            except (KeyError, TypeError, IndexError):
                pass
    elif isinstance(data, dict):
        try:
            temp = data["current_weather"]["temperature"]
            cloud = data["hourly"]["cloudcover"][0]
            hum = data["hourly"]["relativehumidity_2m"][0]
            features_list.append([cloud, temp, hum])
            valid_coords.append(coords[0])
        except (KeyError, TypeError, IndexError):
            pass
            
    if not features_list:
        return simulate_heatmap(coords)
        
    features_array = np.array(features_list)
    predictions = model.predict(features_array).tolist()
    
    result = []
    for (lat_val, lon_val), pred_val in zip(valid_coords, predictions):
        weight = 0.2 # Low
        if pred_val == 1: weight = 0.6 # Med
        elif pred_val == 2: weight = 1.0 # High
        
        result.append({
            "lat": lat_val,
            "lng": lon_val,
            "weight": weight,
            "prediction": int(pred_val)
        })
        
    return {"heatmap": result}

frontend_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "../frontend"))
# app.mount("/", StaticFiles(directory=frontend_dir, html=True), name="frontend")

@app.get("/")
async def serve_index():
    return FileResponse(os.path.join(frontend_dir, "index.html"))

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 8001))
    uvicorn.run(app, host="0.0.0.0", port=port)
