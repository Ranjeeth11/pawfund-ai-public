"""Small synthetic-only command-line entry point."""

from __future__ import annotations

import argparse
import csv
import json
from dataclasses import asdict
from pathlib import Path

from pawfund.config import load_config
from pawfund.data.images import validate_image
from pawfund.data.schema import DatasetSchema, validate_records
from pawfund.data.splitting import group_train_validation_split


def validate_synthetic(root: Path) -> int:
    config = load_config(root / "configs" / "synthetic.json")
    fixture = root / "tests" / "fixtures" / "synthetic" / "synthetic_records.csv"
    with fixture.open(newline="", encoding="utf-8") as file:
        records = list(csv.DictReader(file))
    schema = DatasetSchema(
        id_column=config.id_column,
        group_column=config.group_column,
        target_column=config.target_column,
        required_columns=("image_path", "fixture_label"),
        allow_missing_target=True,
        target_min=0.0,
        target_max=100.0,
    )
    report = validate_records(records, schema)
    valid_image, image_error = validate_image(
        root / "tests" / "fixtures" / "synthetic" / "synthetic_rgb.png"
    )
    invalid_image, _ = validate_image(
        root / "tests" / "fixtures" / "synthetic" / "synthetic_invalid_image.bin"
    )
    if not report.valid or not valid_image or invalid_image:
        print(json.dumps({"schema_report": asdict(report), "image_error": image_error}, indent=2))
        return 1
    split = group_train_validation_split(
        records,
        group_column=config.group_column,
        validation_fraction=config.validation_fraction,
        seed=config.seed,
    )
    print(
        json.dumps(
            {
                "status": "synthetic validation passed",
                "rows": report.row_count,
                "missing_targets": report.missing_target_count,
                "train_rows": len(split.train_indices),
                "validation_rows": len(split.validation_indices),
                "split_sha256": split.split_sha256,
                "real_data_used": False,
                "model_trained": False,
            },
            indent=2,
        )
    )
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(prog="pawfund", description="PawFund AI M0 utilities")
    parser.add_argument("command", choices=("validate-synthetic",))
    arguments = parser.parse_args()
    if arguments.command == "validate-synthetic":
        return validate_synthetic(Path(__file__).resolve().parents[2])
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
