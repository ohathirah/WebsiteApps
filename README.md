# WebsiteApps

## Athirah's Journal (insurance agent planning workbook)

`insurance-workbook/` is a web app that works offline and can be added to a phone's home screen. It tracks quotation requests, follow-ups, rejected cases and policies in force. Amounts are in RM.

- You enter each case once in the Master Tracker, and the other tabs filter it by status.
- The Copywriting tab saves reusable WhatsApp messages and social posts. Settings holds your profile and photo.
- Fonts: Inter Tight and Newsreader, under the SIL Open Font License (see `insurance-workbook/fonts/`).
- All data stays in the browser on the device. Use **More → Download backup** regularly.
- To run it locally: `cd insurance-workbook && python3 -m http.server`, then open http://localhost:8000.

## My Receipts (receipt photos to Google Drive)

`receipts/` is a web app that turns receipt photos into PDFs and files them in Google Drive, as `My Receipts / <folder> / 2026-12-27_Petronas_RM50.00.pdf`. PDFs are made in the browser, and receipts wait on the device until they reach Drive.

There are two ways to connect to Drive:

- **On claude.ai** (`drive-claude.js`): uses the viewer's own Google Drive connector, with no set-up. Build it with `python3 receipts/build-claude.py OUTPUT_DIR`.
- **On your own website** (`drive.js`): needs a Google OAuth Client ID (type: Web application). The steps are on the app's **Setup** screen. Enter the ID there on each device, or once in `receipts/config.js`. Never add a client secret. This version uses the `drive.file` permission, so it sees only files it created itself.

To run it locally: `cd receipts && python3 -m http.server`, then open http://localhost:8000.
