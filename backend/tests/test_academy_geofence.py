"""
Unit tests for the academy geofence math (no DB, no server needed).

Run directly: python backend/tests/test_academy_geofence.py
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app.routes.academy import _haversine_distance_m, _evaluate_geofence

passed = 0
failed = 0


def check(label, condition):
    global passed, failed
    if condition:
        passed += 1
        print(f"  PASS: {label}")
    else:
        failed += 1
        print(f"  FAIL: {label}")


# ── _haversine_distance_m ─────────────────────────────────────────

print("_haversine_distance_m")

check("same point is 0m", _haversine_distance_m(12.9716, 77.5946, 12.9716, 77.5946) == 0)

# ~1 degree of latitude is ~111km
dist = _haversine_distance_m(0.0, 0.0, 1.0, 0.0)
check("1 deg latitude ~111km", 110_000 < dist < 112_000)

# Two points ~100m apart (small offset in latitude)
close_dist = _haversine_distance_m(12.9716, 77.5946, 12.97250, 77.5946)
check("small offset is roughly 100m", 90 < close_dist < 110)

check("distance is symmetric", (
    round(_haversine_distance_m(12.9716, 77.5946, 13.0, 77.6), 6)
    == round(_haversine_distance_m(13.0, 77.6, 12.9716, 77.5946), 6)
))

# ── _evaluate_geofence ─────────────────────────────────────────────

print("_evaluate_geofence")

VENUE_LAT, VENUE_LNG = 12.9716, 77.5946

# Missing coordinates -> unverified, passed through (not rejected)
r = _evaluate_geofence(175, None, None, None, VENUE_LAT, VENUE_LNG)
check("missing lat/lng is unverified and passes", r["location_unverified"] is True and r["within_radius"] is True)

# Good accuracy, well within radius -> passes, verified
r = _evaluate_geofence(175, 12.9716, 77.5946, 10, VENUE_LAT, VENUE_LNG)
check("on-site with good accuracy passes and is verified", r["within_radius"] is True and r["location_unverified"] is False)

# Good accuracy, far outside radius -> fails, verified (real rejection, not a bypass)
far_lat = 12.9716 + 0.01  # roughly ~1.1km away
r = _evaluate_geofence(175, far_lat, 77.5946, 10, VENUE_LAT, VENUE_LNG)
check("far away with good accuracy is rejected", r["within_radius"] is False and r["location_unverified"] is False)
check("rejection still reports a distance", r["distance_m"] is not None and r["distance_m"] > 175)

# Accuracy worse than the radius -> unverified and passed through, even though the raw
# reading would have looked "on-site" (this is the accuracy-fallback bug fix under test)
r = _evaluate_geofence(175, 12.9716, 77.5946, 500, VENUE_LAT, VENUE_LNG)
check("bad accuracy is unverified and bypasses the distance check", r["location_unverified"] is True and r["within_radius"] is True)

# Accuracy exactly equal to radius is still trusted (boundary is exclusive on the bad side)
r = _evaluate_geofence(175, 12.9716, 77.5946, 175, VENUE_LAT, VENUE_LNG)
check("accuracy equal to radius is trusted", r["location_unverified"] is False)

# Accuracy worse than radius still overrides even when the true distance is far
r = _evaluate_geofence(175, far_lat, 77.5946, 500, VENUE_LAT, VENUE_LNG)
check("bad accuracy bypasses check even when actually far away", r["location_unverified"] is True and r["within_radius"] is True)

print(f"\n{passed} passed, {failed} failed")
sys.exit(1 if failed else 0)
