import pytest
from PIL import Image

from pawfund.features import extract_visual_statistics


def test_extracts_finite_bounded_statistics_from_synthetic_image(fixture_dir):
    values = extract_visual_statistics(fixture_dir / "synthetic_rgb.png")

    assert set(values) == {
        "aspect_ratio",
        "red_mean",
        "green_mean",
        "blue_mean",
        "red_stddev",
        "green_stddev",
        "blue_stddev",
        "luminance_mean",
        "luminance_stddev",
        "edge_mean",
    }
    assert all(0.0 <= value <= 1.0 for key, value in values.items() if key != "aspect_ratio")
    assert values["aspect_ratio"] > 0


def test_statistics_are_deterministic_for_same_resize_size(tmp_path):
    path = tmp_path / "synthetic_solid.png"
    Image.new("RGB", (24, 12), (128, 64, 32)).save(path)

    first = extract_visual_statistics(path, resize_size=32)
    second = extract_visual_statistics(path, resize_size=32)

    assert first == second
    assert first["aspect_ratio"] == 2.0
    assert first["red_stddev"] == 0.0
    assert first["luminance_stddev"] == 0.0


def test_rejects_bad_resize_size_and_corrupt_file(fixture_dir):
    with pytest.raises(ValueError, match="at least 8"):
        extract_visual_statistics(fixture_dir / "synthetic_rgb.png", resize_size=4)
    with pytest.raises(ValueError, match="unable to read image"):
        extract_visual_statistics(fixture_dir / "synthetic_invalid_image.bin")
