# WebsiteApps

## Athirah's Journal (insurance agent planning workbook)

`insurance-workbook/` is a web app that works offline and can be added to a phone's home screen. It tracks quotation requests, follow-ups, rejected cases and policies in force. Amounts are in RM.

- You enter each case once in the Master Tracker, and the other tabs filter it by status.
- The Copywriting tab saves reusable WhatsApp messages and social posts. Settings holds your profile and photo.
- Fonts: Inter Tight and Newsreader, under the SIL Open Font License (see `insurance-workbook/fonts/`).
- All data stays in the browser on the device. Use **More → Download backup** regularly.
- To run it locally: `cd insurance-workbook && python3 -m http.server`, then open http://localhost:8000.

## Social media command centre

`social-command-centre/` is a planner for TikTok, Instagram, Threads and YouTube (Tea With Siti, every Friday). It has a dashboard, content strategy, a 30-day calendar and tracker, Week 1 scripts and captions, a social media report (import CSV exports from TikTok Studio, Meta Business Suite or YouTube Studio), and a weekly scorecard. Times are in MYT.

- It works offline and can be added to a phone's home screen (Setup → Put this on your phone's home screen).
- All data stays in the browser on each device. Use **Setup → Copy backup** and **Restore from paste** to move it between devices.
- For a weekly review, press **Performance → Copy data for Claude** and paste it with "Run my weekly review".
- To run it locally: `cd social-command-centre && python3 -m http.server`, then open http://localhost:8000.

## My Receipts (receipt photos to PDF)

`receipts/` is a stand-alone web app that turns receipt photos into PDFs, sorted into folders. It connects to nothing: no accounts, no API, no server.

- Save PDFs one at a time through the phone's share sheet or as downloads, or save everything as a ZIP: `2027 Receipts / <folder> / 2027-01-05_Petronas_RM50.00.pdf`.
- Receipts live only in the browser on the device until they are saved out, and the app marks which ones are not saved yet.
- To run it locally: `cd receipts && python3 -m http.server`, then open http://localhost:8000.

## Qada' Solat

Moved to its own repository: https://github.com/ohathirah/QadaSolat. `qada/` only holds a notice pointing to the new address.
