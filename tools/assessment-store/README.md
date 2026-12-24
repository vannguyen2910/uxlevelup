# Assessment report store

A small Google Apps Script that saves each finished self-assessment as a Markdown file in a private
Drive folder. The website posts to it from `src/pages/training/assessment/engine.js` (`REPORT_STORE_URL`).

## First deploy

1. Create a standalone project at script.google.com named `Assessment Report Store`.
2. Replace the contents of `Code.gs` with the file in this folder.
3. Project Settings > Script properties: add `REPORTS_FOLDER_ID`, the ID at the end of the Drive folder's URL.
   Never write the ID in this repo, which is public. Keep the folder's sharing on Restricted.
4. Deploy > New deployment > Web app. Execute as **Me**, who has access **Anyone**. Authorize when asked.
5. Put the `/exec` URL in `REPORT_STORE_URL`.

## Later edits

Use Deploy > Manage deployments > Edit > New version. The URL stays the same. A new deployment gets a new URL.

Deleting the project or its deployment stops reports from being saved. When that happens, the
"Self-assessment completed" email says REPORT NOT SAVED and contains the report.

The last line of each file (`<!-- share:...`) feeds the share link. Deleting the file or that line breaks its link.

## Daily check

`.github/workflows/check-report-store.yml` runs `check.sh` every morning. It reads back a permanent sample
report (`_KHÔNG XOÁ - file mẫu để kiểm tra hằng ngày.md` in the reports folder), and GitHub emails the owner if that fails.
Never delete that file. GitHub pauses the schedule after 60 days without repo activity: turn it back on in the Actions tab.
