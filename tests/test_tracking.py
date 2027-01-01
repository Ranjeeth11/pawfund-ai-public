import json

import pytest

from pawfund.tracking import build_run_record, write_run_record


def test_run_record_defaults_metrics_to_absent_and_cost_to_zero():
    record = build_run_record(
        experiment_id="SYN-001",
        config={"seed": 42},
        split_sha256="a" * 64,
    )
    assert record["metrics"] == {}
    assert record["method"] == "not-run"
    assert record["decision"] == "pending"
    assert record["license_status"] == "not-applicable-synthetic"
    assert record["cost"]["additional_spend_inr"] == 0
    assert record["cost"]["gpu_hours"] is None
    assert record["timing_seconds"] is None
    assert record["data_version"] == "synthetic-m0"


def test_record_write_is_valid_json(tmp_path):
    path = tmp_path / "nested" / "run.json"
    record = build_run_record(experiment_id="SYN-001", config={}, split_sha256="b" * 64)
    write_run_record(record, path)
    assert json.loads(path.read_text(encoding="utf-8")) == record


def test_record_rejects_bad_hash_and_metric():
    with pytest.raises(ValueError, match="SHA256"):
        build_run_record(experiment_id="SYN-001", config={}, split_sha256="bad")
    with pytest.raises(ValueError, match="numeric or null"):
        build_run_record(
            experiment_id="SYN-001",
            config={},
            split_sha256="a" * 64,
            metrics={"rmse": "unknown"},
        )
    with pytest.raises(ValueError, match="finite"):
        build_run_record(
            experiment_id="SYN-001",
            config={},
            split_sha256="a" * 64,
            metrics={"rmse": float("nan")},
        )
