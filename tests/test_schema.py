from pawfund.data import DatasetSchema, validate_records


def test_synthetic_records_allow_and_count_missing_target(fixture_dir):
    import csv

    with (fixture_dir / "synthetic_records.csv").open(newline="", encoding="utf-8") as file:
        rows = list(csv.DictReader(file))
    report = validate_records(
        rows,
        DatasetSchema(
            id_column="record_id",
            group_column="duplicate_group",
            target_column="synthetic_target",
            required_columns=("image_path", "fixture_label"),
            target_min=0,
            target_max=100,
        ),
    )
    assert report.valid
    assert report.row_count == 8
    assert report.missing_target_count == 1


def test_missing_target_can_be_an_error():
    report = validate_records(
        [{"id": "a", "group": "g", "target": None}],
        DatasetSchema("id", "group", "target", (), allow_missing_target=False),
    )
    assert not report.valid
    assert report.missing_target_count == 1
    assert "target is missing" in {issue.message for issue in report.issues}


def test_duplicate_ids_and_invalid_target_are_reported():
    report = validate_records(
        [
            {"id": "a", "group": "g1", "target": "NaN"},
            {"id": "a", "group": "g2", "target": "not-a-number"},
        ],
        DatasetSchema("id", "group", "target", ()),
    )
    assert not report.valid
    messages = [issue.message for issue in report.issues]
    assert "duplicate record ID" in messages
    assert "target is not finite" in messages
    assert "target is not numeric" in messages


def test_required_columns_and_group_are_validated():
    report = validate_records(
        [{"id": "a", "group": "", "target": 3}],
        DatasetSchema("id", "group", "target", ("feature",)),
    )
    assert not report.valid
    assert {issue.column for issue in report.issues} == {"feature", "group"}


def test_target_overflow_is_reported_instead_of_escaping_validation():
    report = validate_records(
        [{"id": "a", "group": "g", "target": 10**1000}],
        DatasetSchema("id", "group", "target", ()),
    )
    assert not report.valid
    assert "target is not numeric" in {issue.message for issue in report.issues}
