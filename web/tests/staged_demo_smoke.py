"""Private staged-demo browser test; all inputs generated, no external requests."""

import os
from pathlib import Path
from tempfile import TemporaryDirectory

from candidate_parity import fixtures
from playwright.sync_api import expect, sync_playwright

BASE = "http://127.0.0.1:4175/pawfund/"
MODEL = BASE + "models/e08b_private_model.onnx"
with sync_playwright() as p, TemporaryDirectory() as tmp:
    files = list(fixtures(Path(tmp)))[:2]
    browser = p.chromium.launch(
        executable_path=os.environ.get("CHROMIUM_PATH"), args=["--no-sandbox"]
    )
    page = browser.new_page(viewport={"width": 390, "height": 844})
    requests, errors = [], []
    page.on("request", lambda r: requests.append((r.url, r.method)))
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(BASE)
    expect(page.get_by_role("heading", name="Campaign details")).to_be_visible()
    compare = page.get_by_role("button", name="Compare photos with AI")
    expect(compare).to_be_disabled()
    page.get_by_label("I have permission to use these photos.").check()
    page.get_by_label("Add campaign photos").set_input_files([str(f) for f in files])
    expect(compare).to_be_enabled()
    assert all(url != MODEL for url, _ in requests)
    # A missing model must leave the manual workflow available.
    page.route(MODEL, lambda route: route.fulfill(status=404, body="missing"))
    compare.click()
    expect(page.get_by_role("alert")).to_contain_text("Model download unavailable")
    expect(page.get_by_role("radio", name="Photo 1")).to_be_checked()
    expect(page.locator(".score-label")).to_have_count(0)
    page.unroute(MODEL)
    compare.click()
    expect(page.get_by_text("Photo comparison complete.", exact=False)).to_be_visible(
        timeout=120_000
    )
    expect(page.locator(".score-label")).to_have_count(2)
    assert len([url for url, _ in requests if url == MODEL]) == 2
    page.get_by_role("button", name="Use suggested photo").click()
    page.get_by_role("radio", name="Photo 2").check()
    expect(page.get_by_role("radio", name="Photo 2")).to_be_checked()
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    assert all(
        url.startswith((BASE, "blob:", "data:")) and method == "GET" for url, method in requests
    ), requests
    assert not errors, errors
    browser.close()
print(
    "PASS: on-demand same-origin model at nested path, missing-model fallback, "
    "actual scores, manual override, mobile width, no photo uploads."
)
