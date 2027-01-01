"""Local-only browser smoke test. Requires Pillow, Playwright and Chromium."""

import os
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory

from PIL import Image
from playwright.sync_api import expect, sync_playwright


def image_bytes(color):
    buffer = BytesIO()
    Image.new("RGB", (640, 480), color).save(buffer, format="PNG")
    return buffer.getvalue()


with sync_playwright() as p, TemporaryDirectory() as tmp:
    browser = p.chromium.launch(
        executable_path=os.environ.get("CHROMIUM_PATH"), args=["--no-sandbox"]
    )
    page = browser.new_page(viewport={"width": 1280, "height": 900}, accept_downloads=True)
    errors = []
    external = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on(
        "request",
        lambda r: external.append(r.url)
        if not r.url.startswith(("http://127.0.0.1:4173/", "blob:", "data:"))
        else None,
    )
    page.goto("http://127.0.0.1:4173/")
    expect(page.get_by_role("heading", name="Campaign details")).to_be_visible()
    expect(page.get_by_role("button", name="Save draft")).to_be_enabled()
    page.get_by_label("Shelter name").fill("Synthetic Test Shelter")
    page.get_by_label("Pet name").fill("Test Pet")
    page.get_by_label("Fundraising goal").fill("500.25")
    page.get_by_label("Verified care facts").press_sequentially(
        "Synthetic example: food and recovery support."
    )
    expect(page.get_by_label("Verified care facts")).to_have_value(
        "Synthetic example: food and recovery support."
    )
    page.get_by_label("I have permission to use these photos.").check()
    upload = page.get_by_label("Add campaign photos")
    upload.set_input_files({"name": "fake.png", "mimeType": "image/png", "buffer": b"bad"})
    expect(page.get_by_role("alert")).to_contain_text("Invalid or oversized")
    upload.set_input_files(
        [
            {"name": "synthetic-a.png", "mimeType": "image/png", "buffer": image_bytes("teal")},
            {"name": "synthetic-b.png", "mimeType": "image/png", "buffer": image_bytes("orange")},
        ]
    )
    expect(page.get_by_text("Photos added.")).to_be_visible()
    page.get_by_role("radio", name="Photo 2").check()
    share = page.get_by_role("button", name="Download demo supporter text (TXT)")
    expect(share).to_be_disabled()
    page.get_by_label("I confirm these facts").check()
    expect(share).to_be_enabled()
    with page.expect_download() as txt:
        share.click()
    text_path = Path(tmp) / "supporter.txt"
    txt.value.save_as(text_path)
    content = text_path.read_text(encoding="utf-8")
    assert "DEMONSTRATION ONLY" in content
    assert "MYR 500.25" in content and "Synthetic Test Shelter" in content
    assert "https://example.org/donate" in content
    assert "PawFund does not collect, process or verify donations." in content
    expect(page.get_by_role("button", name="Simulate donation", exact=True)).to_be_enabled()
    with page.expect_download() as dl:
        page.get_by_role("button", name="Download campaign poster (PNG)").click()
    dest = Path(tmp) / "poster.png"
    dl.value.save_as(dest)
    with Image.open(dest) as image:
        assert image.size == (1080, 1350) and image.format == "PNG"
    page.get_by_role("button", name="Simulate donation", exact=True).click()
    page.get_by_role("button", name="Cancel", exact=True).click()
    expect(page.get_by_text("simulated cancelled", exact=True)).to_be_visible()
    page.get_by_role("button", name="Simulate donation", exact=True).click()
    page.get_by_role("button", name="Test failure", exact=True).click()
    expect(page.get_by_text("simulated failure", exact=True)).to_be_visible()
    page.get_by_role("button", name="Simulate donation", exact=True).click()
    page.get_by_role("button", name="Confirm simulation").click()
    expect(page.get_by_text("simulated success", exact=True)).to_be_visible()
    expect(page.get_by_text("MYR 20.00", exact=True)).to_be_visible()
    page.get_by_role("button", name="Save draft").click()
    expect(page.get_by_text("Draft saved on this browser only.")).to_be_visible()
    page.reload()
    expect(page.get_by_text("Saved local draft restored.")).to_be_visible()
    expect(page.get_by_label("Pet name")).to_have_value("Test Pet")
    expect(page.get_by_role("radio", name="Photo 2")).to_be_checked()
    expect(page.get_by_text("MYR 20.00", exact=True)).to_be_visible()
    page.set_viewport_size({"width": 390, "height": 844})
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    page.get_by_role("button", name="Delete draft & reset").click()
    page.get_by_role("button", name="Confirm delete & reset").click()
    expect(page.get_by_text("Local draft deleted and workspace reset.")).to_be_visible()
    page.reload()
    expect(page.get_by_label("Pet name")).to_have_value("")
    assert not errors, errors
    assert not external, external
    browser.close()
print(
    "PASS: corrupt photo rejection, two photo import, manual selection, 1080x1350 PNG download, "
    "supporter TXT download, simulation, local save/reload/delete, mobile width, "
    "no external requests or page errors"
)
