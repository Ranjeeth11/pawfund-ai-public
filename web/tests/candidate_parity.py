"""Private, local-only validation of the exact E08B weights using original JPEGs."""

import argparse
import hashlib
import json
import os
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

SHA = "8e363b8435825592761d7418dbc5e82bd903310193c8a13d7760fd820a4e53f9"
SIZE = 16_018_439
MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)
URL = "http://127.0.0.1:4174/"


def fixtures(directory):
    """32 deterministic non-pet RGB patterns; never competition photographs."""
    for i in range(32):
        w, h = [(63, 97), (320, 201), (801, 603), (224, 224)][i % 4]
        y, x = np.indices((h, w), dtype=np.int32)
        rgb = np.stack(
            (
                (x * (i % 5 + 1) + y * 2 + i * 21) % 256,
                (y * (i % 7 + 1) + 17 * (x // (i + 3))) % 256,
                (x // 3 + y // 2 + i * 13) % 256,
            ),
            axis=-1,
        ).astype(np.uint8)
        image = Image.fromarray(rgb)
        exif = image.getexif()
        exif[274] = [1, 3, 6, 8][(i // 4) % 4]
        file = directory / f"fixture-{i:02d}.jpg"
        image.save(file, quality=90, subsampling=0, exif=exif)
        with Image.open(file) as decoded:
            decoded = ImageOps.exif_transpose(decoded).convert("RGB")
            w, h = decoded.size
            new_w = 256 * w // min(w, h)
            new_h = 256 * h // min(w, h)
            resized = decoded.resize((new_w, new_h), Image.Resampling.BICUBIC)
            left, top = round((new_w - 224) / 2), round((new_h - 224) / 2)
            crop = resized.crop((left, top, left + 224, top + 224))
            tensor = ((np.asarray(crop, dtype=np.float32) / 255 - MEAN) / STD).transpose(2, 0, 1)
            np.ascontiguousarray(tensor, dtype="<f4").tofile(file.with_suffix(".f32"))
        yield file


def ranks(x):
    indexed = sorted(enumerate(x), key=lambda p: p[1])
    out = np.empty(len(x), dtype=float)
    a = 0
    while a < len(x):
        b = a + 1
        while b < len(x) and indexed[b][1] == indexed[a][1]:
            b += 1
        for j in range(a, b):
            out[indexed[j][0]] = (a + b - 1) / 2
        a = b
    return out


def comparison(reference, observed):
    a, b = np.array(reference, dtype=float), np.array(observed, dtype=float)
    if len(a) != 32 or b.shape != a.shape or not np.isfinite(a).all() or not np.isfinite(b).all():
        raise ValueError("Invalid score vector")
    if not ((1 <= a).all() and (a <= 100).all() and (1 <= b).all() and (b <= 100).all()):
        raise ValueError("Invalid score range")
    delta = np.abs(a - b)
    ra, rb = ranks(a), ranks(b)
    rho = float(np.corrcoef(ra, rb)[0, 1]) if np.ptp(ra) and np.ptp(rb) else None
    max_abs, mean_abs = float(delta.max()), float(delta.mean())
    return {
        "max_abs": max_abs,
        "mean_abs": mean_abs,
        "spearman": rho,
        "top_choice_consistent": bool(
            set(np.flatnonzero(a == a.max())) & set(np.flatnonzero(b == b.max()))
        ),
        "pass": max_abs <= 0.10 and mean_abs <= 0.03 and rho is not None and rho >= 0.99,
    }


def validate_model(path):
    if path.stat().st_size != SIZE or hashlib.sha256(path.read_bytes()).hexdigest() != SHA:
        raise ValueError("Wrong model bytes: use the exact E08B artifact")


def timing(values):
    a = np.array(values, dtype=float)
    if not np.isfinite(a).all() or (a < 0).any():
        raise ValueError("Invalid timing")
    return {"p50": float(np.percentile(a, 50)), "p95": float(np.percentile(a, 95))}


def self_test():
    with tempfile.TemporaryDirectory() as tmp:
        files = list(fixtures(Path(tmp)))
        assert len(files) == 32
        assert all(f.with_suffix(".f32").stat().st_size == 3 * 224 * 224 * 4 for f in files)
        assert len({hashlib.sha256(f.read_bytes()).hexdigest() for f in files}) == 32
        assert all(
            np.isfinite(np.fromfile(f.with_suffix(".f32"), dtype="<f4")).all() for f in files
        )
        try:
            validate_model(files[0])
        except ValueError:
            pass
        else:
            raise AssertionError("Wrong file was accepted")
    expected = list(range(1, 33))
    assert comparison(expected, expected)["pass"]
    assert not comparison(expected, expected[::-1])["pass"]
    assert not comparison([1] * 32, [1] * 32)["pass"]
    assert not comparison(expected, [v + 0.05 for v in expected])["pass"]
    assert ranks([1, 1, 3]).tolist() == [0.5, 0.5, 2.0]
    print(
        "PASS: 32 original fixtures, tensor integrity, checksum rejection, "
        "acceptance thresholds and tie ranks"
    )


def run(model):
    validate_model(model)
    import onnxruntime as ort
    from playwright.sync_api import expect, sync_playwright

    options = ort.SessionOptions()
    options.intra_op_num_threads = 1
    options.inter_op_num_threads = 1
    session = ort.InferenceSession(
        str(model), sess_options=options, providers=["CPUExecutionProvider"]
    )
    with tempfile.TemporaryDirectory() as tmp:
        files = list(fixtures(Path(tmp)))
        tensors = [f.with_suffix(".f32") for f in files]
        reference = []
        for tensor_path in tensors:
            raw = session.run(
                ["score"],
                {"image": np.fromfile(tensor_path, dtype="<f4").reshape(1, 3, 224, 224)},
            )[0].item()
            if not np.isfinite(raw):
                raise ValueError("Non-finite native ONNX output")
            reference.append(float(np.clip(raw, 1, 100)))
        with sync_playwright() as p:
            browser = p.chromium.launch(
                executable_path=os.environ.get("CHROMIUM_PATH"), args=["--no-sandbox"]
            )
            page = browser.new_page()
            external, errors = [], []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.on(
                "request",
                lambda r: external.append(r.url)
                if not r.url.startswith((URL, "blob:", "data:"))
                else None,
            )
            page.goto(URL + "tests/candidate.html")
            page.locator("#model").set_input_files(str(model.resolve()))
            page.locator("#photos").set_input_files([str(f) for f in files])
            page.locator("#tensors").set_input_files([str(f) for f in tensors])
            page.locator("#run").click()
            expect(page.locator("#result")).not_to_have_text("Running", timeout=240_000)
            data = json.loads(page.locator("#result").inner_text())
            version = browser.version
            browser.close()
        if external or errors or data["status"] != "MEASURED":
            raise RuntimeError(
                f"Browser validation failed: {data}, external={external}, errors={errors}"
            )
        samples = data["samples"]
        if [s["id"] for s in samples] != [f.stem for f in files]:
            raise ValueError("Sample order mismatch")
        direct = comparison(reference, [s["tensorScore"] for s in samples])
        image = comparison(reference, [s["imageScore"] for s in samples])
        report = {
            "status": "PASS" if direct["pass"] and image["pass"] else "FAIL",
            "artifact_sha256": SHA,
            "fixture_kind": "32 original deterministic JPEGs",
            "browser": version,
            "native_ort": ort.__version__,
            "cold_load_ms": data["loadMs"],
            "tensor_parity": direct,
            "image_parity": image,
            "warm_inference_ms": timing([s["imageMs"] for s in samples[1:]]),
            "warm_preprocessing_ms": timing([s["preprocessMs"] for s in samples[1:]]),
        }
        print(json.dumps(report, indent=2), flush=True)
        return report["status"] == "PASS"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", type=Path)
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    if args.self_test:
        self_test()
    elif args.model:
        raise SystemExit(0 if run(args.model) else 1)
    else:
        parser.error("Provide --model or --self-test")
