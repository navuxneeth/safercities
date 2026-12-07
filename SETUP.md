# Setup

## A. Switch on reporting (Supabase, free, about 10 minutes)

1. Go to https://supabase.com and sign in with GitHub.
2. New project. Name: `safercities`. Region: **South Asia (Mumbai)**. Set a database password and save it somewhere safe. Plan: Free.
3. When it is ready: **SQL Editor > New query**. Open `supabase/schema.sql` from this repo, change `CHANGE-THIS-SALT-safercities` to any random text, paste the whole file, press **Run**. It should say "Success. No rows returned".
4. **Project Settings > API**. Copy:
   - Project URL (looks like `https://abcd1234.supabase.co`)
   - `anon` `public` key (a long text starting `eyJ...`). Never copy the `service_role` key into the site.
5. Put both into `js/config.js`:
   ```js
   window.SC_CONFIG = {
     supabaseUrl: "https://abcd1234.supabase.co",
     supabaseAnonKey: "eyJ...",
     photoBucket: "report-photos",
   };
   ```
6. Commit and push. Vercel redeploys by itself in under a minute.
7. Test: open `/report` on your phone, send one report, check it on `/map`. Then hide it: **Table Editor > reports > status = hidden**.

The anon key is safe to publish. What it can do is limited by the rules in `schema.sql`.

## B. Hosting on Vercel

If the project is not yet linked to GitHub:
1. https://vercel.com/new > Import Git Repository > `navuxneeth/safercities`. If it isn't listed, click "Adjust GitHub App Permissions" and give Vercel access to this repo.
2. Framework preset: **Other**. Build command: leave empty. Output directory: leave empty (root). Deploy.
3. Every push to `main` redeploys.

## C. Rebuilding data or pages

```bash
pip install pandas openpyxl xlrd
python3 scripts/build_data.py    # data/raw/* -> data/public/*
python3 scripts/build_pages.py   # pages_src/* -> *.html and i18n/en.json
npx serve .                      # preview at http://localhost:3000
```
