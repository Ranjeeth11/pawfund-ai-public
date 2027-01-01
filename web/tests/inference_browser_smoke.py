"""Run the synthetic WASM worker against the isolated test build."""

import json
import os

from playwright.sync_api import expect, sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=os.environ.get("CHROMIUM_PATH"), args=["--no-sandbox"]
    )
    page = browser.new_page()
    external = []
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on(
        "request",
        lambda r: external.append(r.url)
        if not r.url.startswith(("http://127.0.0.1:4174/", "blob:", "data:"))
        else None,
    )
    page.goto("http://127.0.0.1:4174/tests/inference.html")
    expect(page.locator("#result")).not_to_have_text(
        "Running synthetic runtime test…", timeout=45000
    )
    data = json.loads(page.locator("#result").inner_text())
    print(json.dumps(data), flush=True)
    assert data["status"] == "PASS", data
    assert not external, external
    assert not errors, errors
    browser.close()
