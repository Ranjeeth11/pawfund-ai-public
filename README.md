# PawFund AI

An original prototype for the PetFinder.my AI Fur Good hackathon: a local-browser photo comparison and factual fundraising campaign preparation tool. The demonstration simulates payments; it never moves money or predicts donation conversion, medical need, or deservingness.

**[Launch the live demo](https://ranjeeth11.github.io/pawfund-ai-public/)** · [Reproduce the model on Kaggle](https://www.kaggle.com/code/ranjeethnarayanasamy/pawfund-ai-reproducible-photo-engagement-model?scriptVersionId=389589038)

## What it does

- Import consented photos locally, compare image-engagement proxy scores with a frozen EfficientNet-B0 / Ridge model, and allow manual override.
- Enter confirmed campaign facts, generate a PNG poster and supporter text, and save/delete a local draft.
- Simulate donation outcomes; no live payments, accounts, photo uploads, telemetry, sponsor integration, or paid inference.

## Reproduce the modeling result

Open the [public Kaggle notebook](https://www.kaggle.com/code/ranjeethnarayanasamy/pawfund-ai-reproducible-photo-engagement-model?scriptVersionId=389589038) or `notebooks/pawfund_reproduction.ipynb` in an authorized Kaggle notebook with the official PetFinder.my AI Fur Good competition input. Select CPU, enable internet for the pinned public checkpoint, and Save & Run All. No additional private notebook or manifest is needed. The split regenerates in memory and refuses any checksum mismatch. It scores development folds only, with aggregate output and no raw data export. The observed independent CPU CV RMSE was 18.3477828688; the original GPU development CV was 18.3477826868; the mean baseline was 20.4551994266. The historical isolated holdout RMSE was 18.5995 vs 21.1354 mean baseline; it is not re-evaluated. These are engagement-proxy results, not demonstrated fundraising lift.

## Run and test the application

The `docs/` directory is the prebuilt static browser demo, including the exact released model and runtime. Serve it through a local HTTP server for offline testing. All campaign operations and inference stay in the browser; no real transactions.

Requires Node.js 24+ and npm. From `web/` run `npm ci`, `npm test`, `npm run build`, then `npm run preview`. This source-only build supports manual photo selection and accepts a separately obtained exact approved ONNX artifact. The runnable static demo is in `docs/`; its attributed derived model is in `docs/models/` and may be obtained separately for local source builds. See `web/licenses/MODEL_NOTICE.txt` for checksum and provenance. With a permitted local model file, `npm run stage:demo -- --model /path/to/model.onnx` creates a separate static bundle (not a deployment). Never upload competition records or images. The model is made available only with attribution and organizer permission.

Python synthetic tests: `python -m pip install -e '.[dev]'` then `python -m pytest`, `python -m ruff check .`, and `python -m ruff format --check .`. These tests do not download competition data.

## Automated verification

36 Python and 34 frontend unit tests passed, plus 19 automated desktop/emulated-mobile browser scenarios in the original engineering validation. The published HTTPS demo was checked using two original generated photos: actual model scores 52.1 and 53.7, manual selection, poster and supporter-text download, and simulated receipt creation. This is engineering evidence, not fundraising-conversion evidence.

## License and attribution

Original code copyright 2026 Ranjeeth Narayanasamy; Apache-2.0 (LICENSE). Original written documentation is CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Third-party software and pretrained artifacts retain their respective terms; see NOTICE and `web/licenses/`. Historical competition data credit: PetFinder.my; no redistribution of raw data. No official endorsement or partnership claimed. AI coding assistance: ChatGPT/Codex, with real executed tests and model evaluation. This project is a competition research prototype, not a real payment service.
