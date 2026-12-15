# Deploy PARAL JUMA MASJID with Supabase and Cloudflare

The Windows launcher still runs locally with SQLite. The cloud server reads DATABASE_URL and stores records in the private PostgreSQL schema masjid. The Worker serves the website and authenticated API at one HTTPS address. Household passwords and admin authorization are checked by Express. Leave the masjid schema outside the Supabase Data API exposed schemas.

## 1. Prepare

Use a private GitHub repository. Upload the application source, including cloud/, shared/, Dockerfile, .dockerignore and wrangler.jsonc. Keep the SQLite database, passwords and .env files on your computer. Install Node 22.13 or later, Docker Desktop and the dependencies with npm ci. A Cloudflare Workers Paid account is required for Containers. The five-minute scheduled wake-up keeps the reminder timer active and can incur ongoing compute charges.

## 2. Connect privately from Windows

In your Supabase project select Connect → Direct → Session pooler → URI. Replace the password placeholder with the URL-encoded database password. Use the session pooler on port 5432. In PowerShell 7, from the extracted project folder, enter the following commands. Paste secrets at the hidden prompts, not into the commands themselves.

~~~powershell
$env:DATABASE_URL = Read-Host 'Supabase session pooler URI' -MaskInput
~~~

The driver verifies TLS for remote databases. If your connection needs Supabase's project CA, download its database certificate from the project settings and set DATABASE_CA to the PEM file contents in PowerShell and as a Cloudflare secret.

## 3. Initialize the database once

**For your existing masjid records**, change the default admin password locally first. Stop the local app during final cutover and retain a private backup of the data folder. From the application folder run:

~~~powershell
node cloud/init.js "C:\Users\admin\Desktop\paral\data\mahallu.sqlite"
~~~

The importer needs a version 7 source. It copies accounts, IDs, password hashes, members, extra fields, event posters, tokens, payments, chats, settings and reminder records. The import preserves QR values and advances identity sequences. It omits login sessions; users sign in again. Devices should enable reminders on the new HTTPS origin. The importer requires an unused masjid schema and rolls back on failure. Keep the source private and read-only during this operation.

**For an empty installation**, run these instead:

~~~powershell
$env:MASJID_ADMIN_PASSWORD = Read-Host 'New admin password, 12 or more characters' -MaskInput
node cloud/init.js
Remove-Item Env:MASJID_ADMIN_PASSWORD
~~~

Use username paral with that password. Running the initializer again against an existing installation fails safely.

## 4. Publish

Start Docker Desktop. From the project folder:

~~~powershell
npx wrangler login
npx wrangler secret put DATABASE_URL
~~~

Paste the completed URI at Wrangler's prompt. If asked to create the Worker, use the name in wrangler.jsonc. If required, repeat with DATABASE_CA and paste the PEM certificate. Deploy the Worker and its Node container:

~~~powershell
npx wrangler deploy
Remove-Item Env:DATABASE_URL
~~~

Open the HTTPS workers.dev address Wrangler prints. The first container startup may take a moment. In GitHub, commit future source changes and deploy from the updated checkout. Uploading files to GitHub alone does not execute a deployment.

## 5. Verify before inviting families

Create two sample households in staging with different passwords. Sign in to each in separate browser profiles and check its directory, messages, dues and token passes. Submit a food token, download the admin PDF and scan twice; only the first scan should redeem. Check a saved member after a container restart. Confirm the record exists in the masjid schema in Supabase. Keep the old local database until household, payment and pass counts match.

Local verification uses npm test for SQLite and node tests/postgres.mjs for a temporary PostgreSQL cluster. Both use generated test accounts.

References: [Supabase database connections](https://supabase.com/docs/guides/database/connecting-to-postgres), [Cloudflare Containers](https://developers.cloudflare.com/containers/get-started/), [container secrets](https://developers.cloudflare.com/containers/examples/env-vars-and-secrets/).
