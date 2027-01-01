import json

import pytest

from pawfund.config import load_config


def test_load_config_values(fixture_dir, tmp_path):
    config = load_config(fixture_dir.parents[2] / "configs" / "synthetic.json")
    assert config.seed == 42
    assert config.validation_fraction == 0.25
    assert config.group_column == "duplicate_group"


@pytest.mark.parametrize(
    "payload",
    [
        {
            "seed": -1,
            "validation_fraction": 0.2,
            "id_column": "id",
            "group_column": "g",
            "target_column": "y",
        },
        {
            "seed": 1,
            "validation_fraction": 1,
            "id_column": "id",
            "group_column": "g",
            "target_column": "y",
        },
        {
            "seed": True,
            "validation_fraction": 0.2,
            "id_column": "id",
            "group_column": "g",
            "target_column": "y",
        },
        {
            "seed": 1,
            "validation_fraction": 0.2,
            "id_column": "x",
            "group_column": "x",
            "target_column": "y",
        },
        {
            "seed": 1,
            "validation_fraction": 0.2,
            "id_column": "id",
            "group_column": "g",
            "target_column": "y",
            "extra": 1,
        },
    ],
)
def test_rejects_invalid_config(tmp_path, payload):
    path = tmp_path / "bad.json"
    path.write_text(json.dumps(payload), encoding="utf-8")
    with pytest.raises(ValueError):
        load_config(path)


def test_rejects_non_object_json(tmp_path):
    path = tmp_path / "bad.json"
    path.write_text("[]", encoding="utf-8")
    with pytest.raises(ValueError, match="JSON object"):
        load_config(path)


def test_rejects_malformed_json(tmp_path):
    path = tmp_path / "bad.json"
    path.write_text("{", encoding="utf-8")
    with pytest.raises(json.JSONDecodeError):
        load_config(path)
