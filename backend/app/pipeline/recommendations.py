"""Stage 7: Maintenance Recommendation Engine."""

from __future__ import annotations

from typing import Optional

from ..schemas import QualityDiagnostics, RecommendationOut


def generate_recommendation(
    prediction_label: str,
    confidence: float,
    soiling_coverage_pct: Optional[float],
    quality: QualityDiagnostics,
    is_panel_detected: bool,
) -> RecommendationOut:
    """Produce actionable PV maintenance guidance based on inspection outputs."""
    if not is_panel_detected:
        return RecommendationOut(
            priority="Retake",
            title="Solar Panel Region Required",
            detail=(
                "The computer-vision validator could not reliably confirm a photovoltaic module in this frame. "
                "Select the panel region manually or confirm panel presence before relying on a soiling decision."
            ),
            action_window="Immediate re-frame",
            steps=[
                "Aim the camera directly at the solar panel surface filling 60-90% of the frame.",
                "If a panel is clearly visible in the image, draw a bounding box around it or click Confirm Panel.",
                "Avoid photographing backgrounds, sky-only views, or indoor objects.",
            ],
        )

    if prediction_label == "Uncertain":
        steps = [
            "Capture another frame with even daylight illumination and steady focus.",
            "Move slightly closer to the panel surface so cell grid lines are clearly visible.",
        ]
        if quality.warnings:
            steps.extend(quality.warnings[:2])
        return RecommendationOut(
            priority="Advisory",
            title="Uncertain Prediction — Manual Verification Recommended",
            detail=(
                f"Model confidence ({confidence * 100:.1f}%) is below the configured decision threshold. "
                "Environmental glare, shadows, or partial blur may be affecting certainty."
            ),
            action_window="Verify on next check",
            steps=steps,
        )

    if prediction_label == "Clean":
        steps = [
            "No cleaning intervention required at this time.",
            "Continue routine visual monitoring every 14-30 days or after dust storms.",
        ]
        if quality.warnings:
            steps.append("Note: " + quality.warnings[0])
        return RecommendationOut(
            priority="Normal",
            title="Panel Surface Clean — Maintain Routine Schedule",
            detail=(
                f"No significant dust or particulate contamination detected (confidence {confidence * 100:.1f}%). "
                "Surface transmittance appears unobstructed."
            ),
            action_window="Next routine check in 2-4 weeks",
            steps=steps,
        )

    # prediction_label == "Soiled"
    cov = soiling_coverage_pct or 0.0
    if cov >= 45.0:
        return RecommendationOut(
            priority="Urgent",
            title="Heavy Soiling Detected — Immediate Cleaning Recommended",
            detail=(
                f"Substantial surface contamination detected (~{cov:.1f}% estimated optical coverage, "
                f"confidence {confidence * 100:.1f}%). Heavy dust, mud, or bird droppings can cause localized hot-spotting and irradiance loss."
            ),
            action_window="Within 24-48 hours",
            steps=[
                "Schedule soft-water rinse and non-abrasive microfiber or soft-bristle PV brush cleaning.",
                "Clean during early morning or late evening when glass temperature is cool to avoid thermal shock.",
                "Pay special attention to lower frame rails and any localized bird-dropping spots.",
            ],
        )
    if cov >= 20.0:
        return RecommendationOut(
            priority="Action Required",
            title="Moderate Soiling Detected — Plan Panel Cleaning",
            detail=(
                f"Visible dust accumulation detected across ~{cov:.1f}% of the inspected region "
                f"(confidence {confidence * 100:.1f}%). Cleaning is advised to preserve array yield."
            ),
            action_window="Within 3-7 days",
            steps=[
                "Use demineralized or low-TDS water with a soft squeegee or microfiber mop.",
                "Avoid harsh detergents or abrasive pads that could scratch anti-reflective glass coatings.",
                "Re-inspect after cleaning to log baseline cleanliness.",
            ],
        )

    return RecommendationOut(
        priority="Advisory",
        title="Light Surface Soiling — Monitor or Spot Clean",
        detail=(
            f"Light dust or early contamination detected (~{cov:.1f}% estimated coverage, "
            f"confidence {confidence * 100:.1f}%). Monitor trend or perform light dry/rinse cleaning."
        ),
        action_window="Within 1-2 weeks",
        steps=[
            "Perform a gentle dry microfiber wipe or light deionized water rinse if dry weather persists.",
            "Track soiling progression across subsequent inspections in the Analytics view.",
        ],
    )
