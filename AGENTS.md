# Eventalogy project agent rules

## Database context — always load first
- Before any Firestore/database task, read **`DATABASE_GUIDE.md`** and **`DATABASE_STATE.md`** at the repo root.
- Refresh live numbers after any DB change:
  `cd eventology_backend && node scripts/database-info.js --write`
- Credentials for local admin access: `GOOGLE_APPLICATION_CREDENTIALS` in `eventology_backend/.env` points to `C:/Users/Admin/.config/eventology/firebase-service-account.json`. Never commit keys or `.env`.
- Firestore project `eventalogy-p1`, named database `user-data`, region `asia-south1` (Mumbai). The `(default)` database is empty — always use `user-data`.
- Active catalog scope = launch regions `CG, MP, OD, MH, UK, DEL-NCR, TG, GJ` (`status == "active"` for venues/vendors, `active == true` for locations).
- Never hard-delete catalog records; mark `status: "inactive"` with `deactivationReason` / `duplicateOf` so changes stay reversible.
- Quality semantics: `verified` = live source page + name match; `profileComplete` + `qualityStatus` = full actionable profile. Keep partial records below complete ones and never label partial as verified.
- After modifying catalog data or taxonomy, update `DATABASE_GUIDE.md` changelog and regenerate `DATABASE_STATE.md`.

## Company browser rule — always use the Chrome profile logged in as info.eventalogyint@gmail.com
- For every Eventalogy company task (Google Drive, Gemini, Gmail, Analytics, MilesWeb, Vercel, GitHub, or any company account), use only the real Chrome browser/tab logged in as **Eventalogy International — info.eventalogyint@gmail.com** (`tools.browse`, Chrome on this computer, account `u/2`).
- **Never use the built-in OpenCode browser** (`tools.browser`) for Eventalogy company accounts or company-related tasks.
- Before acting, verify the Chrome tab shows **Google Account: Eventalogy International (info.eventalogyint@gmail.com)**. If Chrome is not connected, reconnect the browser tool instead of switching to the built-in browser.
