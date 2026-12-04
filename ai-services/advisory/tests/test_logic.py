"""Pure-logic tests (no FastAPI needed)."""

import pytest

from app.services import crop_recommender, planting_service, treatment_service

DRY = [{"date": f"2026-11-{16 + i}", "rain_mm": 0, "temp_c": 29} for i in range(7)]
WET = [{"date": f"2026-11-{16 + i}", "rain_mm": 8, "temp_c": 27} for i in range(7)]
FLOOD = [{"date": f"2026-11-{16 + i}", "rain_mm": 40, "temp_c": 25} for i in range(7)]


def assert_evidence_gated(result):
    assert result["verdict"] == "wait"
    assert result["soil_moisture"] == "unknown"
    assert result["confidence"] == 0.2


@pytest.mark.parametrize(
    ("forecast", "expected_rain_onset"),
    [
        pytest.param(DRY, None, id="dry"),
        pytest.param(WET, None, id="wet"),
        pytest.param(FLOOD, "2026-11-16", id="heavy-rain"),
    ],
)
def test_forecast_alone_does_not_establish_planting_readiness(
    forecast, expected_rain_onset
):
    result = planting_service.assess("maize", "loam", forecast)

    assert_evidence_gated(result)
    assert result["rain_onset_date"] == expected_rain_onset


def test_ten_mm_rain_onset_is_informational_not_a_planting_threshold():
    forecast = [
        {"date": "2026-11-16", "rain_mm": 9.9, "temp_c": 27},
        {"date": "2026-11-17", "rain_mm": 10, "temp_c": 27},
        {"date": "2026-11-18", "rain_mm": 20, "temp_c": 27},
    ]

    result = planting_service.assess("maize", "loam", forecast)

    assert_evidence_gated(result)
    assert result["rain_onset_date"] == "2026-11-17"


def test_unsupported_crop_remains_conservative():
    result = planting_service.assess("not_a_crop", "loam", FLOOD)

    assert_evidence_gated(result)
    assert "does not yet have a reviewed planting profile" in result["reason"]


def test_missing_forecast_remains_conservative():
    result = planting_service.assess("maize", "loam", [])

    assert_evidence_gated(result)
    assert result["rain_onset_date"] is None


def test_chichewa_request_reports_english_fallback_metadata():
    result = planting_service.assess("maize", "loam", [], language="ny")

    assert_evidence_gated(result)
    assert result["language"] == "en"
    assert result["language_fallback"] is True


def test_no_forecast_reports_english_metadata_without_fallback():
    result = planting_service.assess("maize", "loam", [])

    assert_evidence_gated(result)
    assert result["language"] == "en"
    assert result["language_fallback"] is False


def test_recommendations_sorted_and_scored():
    recs = crop_recommender.recommend("loam", WET)
    assert len(recs) == 5
    assert [r["score"] for r in recs] == sorted(
        (r["score"] for r in recs), reverse=True
    )
    assert all(0 <= r["score"] <= 1 for r in recs)


def test_treatment_known_and_unknown_labels():
    known = treatment_service.get_treatment("fall_armyworm", 70, "en")
    assert known["organic"] and any("severe" in w for w in known["warnings"])
    unknown = treatment_service.get_treatment("something_new", None, "en")
    assert unknown["warnings"]
