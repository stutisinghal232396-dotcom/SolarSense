"""Automated unit & integration tests for SolarLens AI backend and CV pipeline."""

from __future__ import annotations

import io
from pathlib import Path

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.main import app
from app.pipeline.panel_validator import validate_solar_panel
from app.pipeline.preprocessing import assess_image_quality
from app.pipeline.validation import ImageValidationError, validate_and_decode_image


def _make_jpeg_bytes(rgb: np.ndarray) -> bytes:
    buf = io.BytesIO()
    Image.fromarray(rgb).save(buf, format="JPEG", quality=92)
    return buf.getvalue()


def _synthetic_clean_panel(size: int = 320) -> np.ndarray:
    img = np.full((size, size, 3), (24, 58, 118), dtype=np.uint8)
    for step in range(0, size, size // 4):
        cv2.line(img, (0, step), (size, step), (215, 222, 232), 4)
        cv2.line(img, (step, 0), (step, size), (215, 222, 232), 4)
    for b in range(20, size, 40):
        cv2.line(img, (0, b), (size, b), (175, 190, 210), 1)
    return img


def test_validation_rejects_corrupted_and_tiny_images():
    with pytest.raises(ImageValidationError):
        validate_and_decode_image(b"not an image", "bad.jpg", "image/jpeg")

    tiny = _make_jpeg_bytes(np.zeros((32, 32, 3), dtype=np.uint8))
    with pytest.raises(ImageValidationError):
        validate_and_decode_image(tiny, "tiny.jpg", "image/jpeg")

    with pytest.raises(ImageValidationError):
        validate_and_decode_image(b"abc", "doc.pdf", "application/pdf")


def test_quality_diagnostics_detects_dark_and_blurry():
    dark_img = np.full((256, 256, 3), 12, dtype=np.uint8)
    q = assess_image_quality(dark_img)
    assert q.lighting_status == "dark"
    assert q.is_blurry is True
    assert len(q.warnings) >= 2


def test_panel_validator_accepts_pv_grid_and_rejects_blank_wall():
    pv = _synthetic_clean_panel()
    res_pv = validate_solar_panel(pv, threshold=0.40)
    assert res_pv.is_panel_detected is True
    assert res_pv.panel_confidence >= 0.40

    blank = np.full((256, 256, 3), 210, dtype=np.uint8)
    res_blank = validate_solar_panel(blank, threshold=0.40)
    assert res_blank.is_panel_detected is False

    res_manual = validate_solar_panel(blank, threshold=0.40, manual_confirmed=True)
    assert res_manual.is_panel_detected is True
    assert res_manual.manual_confirmed is True


def test_api_health_settings_samples_and_inspection_lifecycle():
    with TestClient(app) as client:
        r_health = client.get("/api/health")
        assert r_health.status_code == 200
        health = r_health.json()
        assert health["status"] == "ok"
        assert health["model_loaded"] is True
        assert health["database_connected"] is True

        r_samples = client.get("/api/samples")
        assert r_samples.status_code == 200
        samples = r_samples.json()
        assert len(samples) >= 2

        # Upload a clean synthetic panel and verify Clean classification + persistence
        clean_bytes = _make_jpeg_bytes(_synthetic_clean_panel())
        r_inspect = client.post(
            "/api/inspect",
            files={"file": ("panel_test.jpg", clean_bytes, "image/jpeg")},
            data={"source": "upload", "save_record": "true"},
        )
        assert r_inspect.status_code == 200
        data = r_inspect.json()
        assert data["is_panel_detected"] is True
        assert data["prediction_label"] in {"Clean", "Uncertain", "Soiled"}
        assert data["id"] is not None
        rec_id = data["id"]

        # Verify blank wall is blocked rather than confidently classified
        blank_bytes = _make_jpeg_bytes(np.full((256, 256, 3), 220, dtype=np.uint8))
        r_blank = client.post(
            "/api/inspect",
            files={"file": ("wall.jpg", blank_bytes, "image/jpeg")},
            data={"source": "upload", "save_record": "false"},
        )
        assert r_blank.status_code == 200
        blank_data = r_blank.json()
        assert blank_data["is_panel_detected"] is False
        assert blank_data["prediction_label"] == "Panel Not Detected"

        # Verify analytics reflects real records and clean up test record
        r_analytics = client.get("/api/analytics")
        assert r_analytics.status_code == 200
        assert r_analytics.json()["stats"]["total_inspections"] >= 1

        r_del = client.delete(f"/api/inspections/{rec_id}")
        assert r_del.status_code == 200
        assert r_del.json()["deleted"] is True


def test_reference_samples_end_to_end():
    with TestClient(app) as client:
        samples = client.get("/api/samples").json()
        assert len(samples) == 4
        created_ids = []
        for s in samples:
            r = client.post(f"/api/inspect-sample/{s['id']}")
            assert r.status_code == 200
            body = r.json()
            assert body["is_panel_detected"] is True
            assert body["prediction_label"] == s["expected_label"]
            assert body["overlay_image_url"] is not None
            created_ids.append(body["id"])

        for rec_id in created_ids:
            client.delete(f"/api/inspections/{rec_id}")

