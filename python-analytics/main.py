import math
from typing import List
from fastapi import FastAPI
from pydantic import BaseModel, Field

app = FastAPI(title="PropertySphere Analytics & Geospatial API", version="1.0.0")

class AnalyticsRequest(BaseModel):
    total_units: int = Field(..., ge=1)
    occupied_units: int = Field(..., ge=0)
    monthly_rent_potential: float = Field(..., ge=0)
    collected_rent: float = Field(..., ge=0)
    maintenance_cost: float = Field(0, ge=0)
    estimated_property_value: float = Field(..., gt=0)

@app.get("/health")
def health():
    return {"status": "ok", "service": "python-analytics"}

@app.post("/analytics/summary")
def compute_analytics(req: AnalyticsRequest):
    occupancy_rate = round((req.occupied_units / req.total_units) * 100, 2)
    annual_gross_rent = req.collected_rent * 12
    gross_yield = round((annual_gross_rent / req.estimated_property_value) * 100, 2)
    net_yield = round(((annual_gross_rent - req.maintenance_cost * 12) / req.estimated_property_value) * 100, 2)
    arrears = round(max(0.0, req.monthly_rent_potential - req.collected_rent), 2)
    return {
        "occupancy_rate_pct": occupancy_rate,
        "gross_rental_yield_pct": gross_yield,
        "net_rental_yield_pct": net_yield,
        "monthly_arrears_inr": arrears,
    }

def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = math.sin(dlat / 2) ** 2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlng / 2) ** 2
    return round(2 * r * math.asin(math.sqrt(a)), 2)

class GeoItem(BaseModel):
    id: str
    lat: float
    lng: float

@app.post("/geo/distances")
def distances(origin_lat: float, origin_lng: float, properties: List[GeoItem]):
    return [{"id": p.id, "distance_km": haversine_km(origin_lat, origin_lng, p.lat, p.lng)} for p in properties]
