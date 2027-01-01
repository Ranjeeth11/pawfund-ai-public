"""Deterministic image-only statistics for a future CPU baseline."""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageFilter, ImageOps, ImageStat, UnidentifiedImageError


def extract_visual_statistics(path: str | Path, *, resize_size: int = 64) -> dict[str, float]:
    """Extract simple image statistics without labels or external model weights.

    Statistics are computed after EXIF orientation, RGB conversion, and a fixed
    square resize. They are generic candidate features, not a trained score or
    evidence that an image will receive engagement.
    """
    if resize_size < 8:
        raise ValueError("resize_size must be at least 8 pixels")

    try:
        with Image.open(path) as source:
            if source.format not in {"JPEG", "PNG", "WEBP"}:
                raise ValueError(f"unsupported image format: {source.format}")
            oriented = ImageOps.exif_transpose(source).convert("RGB")
            width, height = oriented.size
            if width < 1 or height < 1:
                raise ValueError("image dimensions must be positive")
            normalized = oriented.resize((resize_size, resize_size), Image.Resampling.BILINEAR)
            rgb_stats = ImageStat.Stat(normalized)
            grayscale = normalized.convert("L")
            gray_stats = ImageStat.Stat(grayscale)
            edge_mean = ImageStat.Stat(grayscale.filter(ImageFilter.FIND_EDGES)).mean[0]
    except (OSError, UnidentifiedImageError) as error:
        raise ValueError(f"unable to read image: {error}") from error

    return {
        "aspect_ratio": width / height,
        "red_mean": rgb_stats.mean[0] / 255.0,
        "green_mean": rgb_stats.mean[1] / 255.0,
        "blue_mean": rgb_stats.mean[2] / 255.0,
        "red_stddev": rgb_stats.stddev[0] / 255.0,
        "green_stddev": rgb_stats.stddev[1] / 255.0,
        "blue_stddev": rgb_stats.stddev[2] / 255.0,
        "luminance_mean": gray_stats.mean[0] / 255.0,
        "luminance_stddev": gray_stats.stddev[0] / 255.0,
        "edge_mean": edge_mean / 255.0,
    }
