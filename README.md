# WebsiteApps

## Athirah's Journal (insurance agent planning workbook)

`insurance-workbook/` is a web app that works offline and can be added to a phone's home screen. It tracks quotation requests, follow-ups, rejected cases and policies in force. Amounts are in RM.

- You enter each case once in the Master Tracker, and the other tabs filter it by status.
- The Copywriting tab saves reusable WhatsApp messages and social posts. Settings holds your profile and photo.
- Fonts: Inter Tight and Newsreader, under the SIL Open Font License (see `insurance-workbook/fonts/`).
- All data stays in the browser on the device. Use **More → Download backup** regularly.
- To run it locally: `cd insurance-workbook && python3 -m http.server`, then open http://localhost:8000.

## Resit Saya (receipts to Google Drive)

`resit-drive/` is a web app that turns receipt photos into PDFs and files them in Google Drive, as `Resit Saya / <folder> / 2026-12-27_Petronas_RM50.00.pdf`.

- PDFs are made in the browser. There is no server. Receipts wait on the device until they reach Drive.
- It uses the `drive.file` permission, so it sees only files it created itself. PDFs added to the folders by hand in Drive do not appear in the app.
- It needs a Google OAuth Client ID (type: Web application). The steps are in the app under **Tetapan**. Enter the ID there on each device, or once in `resit-drive/config.js`. Never add a client secret.
- To run it locally: `cd resit-drive && python3 -m http.server`, then open http://localhost:8000.
