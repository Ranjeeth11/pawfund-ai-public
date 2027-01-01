"""Private end-to-end test of the exact real model; never run with raw competition photos."""

import argparse
import os
from pathlib import Path
from tempfile import TemporaryDirectory

from candidate_parity import fixtures, validate_model
from playwright.sync_api import expect, sync_playwright

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--model", type=Path, required=True)
args = parser.parse_args()
validate_model(args.model)

with sync_playwright() as p, TemporaryDirectory() as tmp:
    files = list(fixtures(Path(tmp)))
    browser = p.chromium.launch(
        executable_path=os.environ.get("CHROMIUM_PATH"), args=["--no-sandbox"]
    )
    page = browser.new_page(viewport={"width": 390, "height": 844})
    errors, external = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on(
        "request",
        lambda r: external.append(r.url)
        if not r.url.startswith(("http://127.0.0.1:4173/", "blob:", "data:"))
        else None,
    )
    page.goto("http://127.0.0.1:4173/")
    compare = page.get_by_role("button", name="Compare photos with AI")
    expect(compare).to_be_disabled()
    page.get_by_label("I have permission to use these photos.").check()
    page.get_by_label("Add campaign photos").set_input_files([str(files[0]), str(files[5])])
    expect(compare).to_be_enabled()
    model = page.get_by_label("Load verified ONNX model")

    # Wrong file cannot score or remove manual selection.
    model.set_input_files(
        {
            "name": "wrong.onnx",
            "mimeType": "application/octet-stream",
            "buffer": b"wrong",
        }
    )
    expect(page.get_by_role("alert")).to_contain_text("verified E08B")
    expect(page.locator(".score-label")).to_have_count(0)
    expect(page.get_by_role("radio", name="Photo 1")).to_be_checked()
    model.set_input_files(str(args.model.resolve()))
    expect(page.get_by_text("Photo comparison complete.", exact=False)).to_be_visible(
        timeout=120_000
    )
    expect(page.locator(".score-label")).to_have_count(2)
    scores = [
        float(s.split(":")[1].split("/")[0])
        for s in page.locator(".score-label").all_text_contents()
    ]
    assert all(1 <= score <= 100 for score in scores)
    suggestion = page.locator(".suggestion strong").inner_text()
    recommended = int(suggestion.rsplit(" ", 1)[1])
    assert scores[recommended - 1] == max(scores), (scores, suggestion)
    page.get_by_role("button", name="Use suggested photo").click()
    expect(page.get_by_role("radio", name=f"Photo {recommended}")).to_be_checked()
    other = 3 - recommended
    page.get_by_role("radio", name=f"Photo {other}").check()
    expect(page.get_by_role("radio", name=f"Photo {other}")).to_be_checked()
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    page.get_by_role("button", name="Remove photo 1").click()
    expect(page.locator(".score-label")).to_have_count(0)
    expect(compare).to_be_disabled()
    assert not errors, errors
    assert not external, external
    browser.close()
print(
    "PASS: actual E08B product-mode scoring, wrong model refusal, suggestion, "
    "manual override, invalidation, mobile width, no external requests"
)
