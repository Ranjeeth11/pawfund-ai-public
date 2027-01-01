"""Local M5 audit: no real records, no external network, optional actual weights."""

import argparse
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from time import perf_counter

from candidate_parity import fixtures, validate_model
from playwright.sync_api import expect, sync_playwright

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--axe", type=Path, required=True, help="Local axe-core JS file")
parser.add_argument("--model", type=Path, required=True)
args = parser.parse_args()
validate_model(args.model)

url = "http://127.0.0.1:4173/"
source = args.axe.read_text()
results = {}
with sync_playwright() as p, TemporaryDirectory() as tmp:
    images = list(fixtures(Path(tmp)))[:6]
    browser = p.chromium.launch(
        executable_path=os.environ.get("CHROMIUM_PATH"), args=["--no-sandbox"]
    )
    page = browser.new_page(viewport={"width": 390, "height": 844})
    external, errors, console_errors = [], [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
    page.on(
        "request",
        lambda r: external.append(r.url) if not r.url.startswith((url, "blob:", "data:")) else None,
    )

    def audit(label):
        # DevTools evaluation of local test-only code; never a shipped app dependency.
        page.evaluate(source)
        data = page.evaluate(
            "async () => await axe.run({runOnly:{type:'tag',values:"
            "['wcag2a','wcag2aa','wcag21a','wcag21aa']}})"
        )
        results[label] = {
            "passes": len(data["passes"]),
            "violations": [
                {"id": v["id"], "impact": v["impact"], "targets": [n["target"] for n in v["nodes"]]}
                for v in data["violations"]
            ],
            "incomplete": [
                {"id": v["id"], "targets": [n["target"] for n in v["nodes"]]}
                for v in data["incomplete"]
            ],
        }

    page.goto(url)
    expect(page.get_by_role("heading", name="Campaign details")).to_be_visible()
    audit("empty_mobile")
    # Keyboard navigation: first visible control receives focus.
    page.keyboard.press("Tab")
    assert page.evaluate("document.activeElement?.tagName") == "BUTTON"
    page.get_by_label("Shelter name").fill("Original example")
    page.get_by_label("Pet name").fill("Example pet")
    page.get_by_label("Fundraising goal").fill("200")
    page.get_by_label("Verified care facts").fill("Example campaign: food and shelter.")
    page.get_by_label("I have permission to use these photos.").check()
    upload = page.get_by_label("Add campaign photos")
    upload.set_input_files([str(f) for f in images])
    expect(page.locator(".photo")).to_have_count(6)
    model = page.get_by_label("Load verified ONNX model")
    start = perf_counter()
    model.set_input_files(str(args.model))
    expect(page.get_by_text("Photo comparison complete.", exact=False)).to_be_visible(
        timeout=120_000
    )
    results["six_photo_end_to_end_ms"] = round((perf_counter() - start) * 1000, 2)
    expect(page.locator(".score-label")).to_have_count(6)
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    audit("scored_mobile")
    page.get_by_label("I confirm these facts").check()
    page.get_by_role("button", name="Simulate donation", exact=True).click()
    audit("confirmation_mobile")
    page.get_by_role("button", name="Confirm simulation").click()
    audit("receipt_mobile")
    page.set_viewport_size({"width": 1280, "height": 900})
    audit("receipt_desktop")
    # Check security controls with a damaged local draft (no remote inputs).
    page.evaluate("""async () => {
      const req=indexedDB.open('pawfund-local-v1',1);
      await new Promise((resolve,reject)=>{
        req.onerror=reject;
        req.onsuccess=()=>{
          const db=req.result,tx=db.transaction('drafts','readwrite');
          tx.objectStore('drafts').put({schemaVersion:1,campaign:{storyFacts:null},goal:'',
                                      photos:[],events:[]},'current');
          tx.oncomplete=()=>{db.close();resolve();};
          tx.onerror=reject;
        };
      });
    }""")
    page.reload()
    expect(page.get_by_role("alert")).to_contain_text("Local draft could not be loaded")
    expect(page.get_by_role("heading", name="Campaign details")).to_be_visible()
    page.get_by_role("button", name="Delete draft & reset").click()
    page.get_by_role("button", name="Confirm delete & reset").click()
    expect(page.get_by_text("Local draft deleted")).to_be_visible()
    assert not errors, errors
    assert not external, external
    results["console_errors"] = console_errors
    browser.close()

print(json.dumps(results, indent=2), flush=True)
if any(v["violations"] for v in results.values() if isinstance(v, dict)):
    raise SystemExit(1)
