# WebsiteApps

## Athirah's Journal (insurance agent planning workbook)

`insurance-workbook/` is a web app that works offline and can be added to a phone's home screen. It tracks quotation requests, follow-ups, rejected cases and policies in force. Amounts are in RM.

- You enter each case once in the Master Tracker, and the other tabs filter it by status.
- The Copywriting tab saves reusable WhatsApp messages and social posts. Settings holds your profile and photo.
- Fonts: Inter Tight and Newsreader, under the SIL Open Font License (see `insurance-workbook/fonts/`).
- All data stays in the browser on the device. Use **More → Download backup** regularly.
- To run it locally: `cd insurance-workbook && python3 -m http.server`, then open http://localhost:8000.

## Social media command centre

`social-command-centre/index.html` is a one-page planner for TikTok, Instagram, Facebook and YouTube. It has a dashboard, content strategy, a 30-day calendar and tracker, Week 1 scripts and captions, a comment and DM inbox with reply templates, a social media report with audience and views (import CSV exports from TikTok, Meta Business Suite or YouTube Studio to see which pillars, formats, times and video lengths get the most views), and a weekly scorecard. Times are in MYT. Data stays in the browser, so use **Setup → Copy backup**. To review a week, press **Performance → Copy data for Claude** and paste it with "Run my weekly review".
