# NSCET Appraisal – HoD / VP / Principal / Officers

The appraisal site of the **HoD, Vice Principal, Principal, Secretary, Placement Officer, Placement Co-ordinator, Librarian and
Physical Director**, separate from the staff site (facultysa.nscet.org).

- Each role logs in and fills **its own appraisal** (HoD form per semester, VP / Principal per year, the four officer forms per semester).
  The HoD form has nothing compulsory: a section left empty gets 0 marks.
- **Staff appraisals** come from the MySQL database this site shares with the staff site. The staff site writes them; this site only
  reads their entries and proofs and adds the review marks. It never touches the Google Sheet.
- **Review**: HoD → Vice Principal / Principal → Secretary, with marks and remarks per section, the deviation, Proceed / Finalise, and an
  audit log. The HoD sees the submitted staff appraisals of their department.
- **From 2026-27** a staff appraisal is one form per semester, by designation (Assistant Professor non-PhD / with PhD, Associate
  Professor, Professor), in five categories totalling 100. The review page shows the **outcome**: below 60 Falls short, 60–79 Meets,
  80 and above Exceeds (with half of the Category II marks), and Falls short whenever a mandatory item is missed. The faculty answers
  the mandatory items and the HoD confirms them in the checklist; the year figure is the average of the submitted semesters. The
  **Period** picker on the lists, reports and dashboards switches between 2025-26 and the semesters.

Everything is kept in **MySQL** (see [Database](#database-on-the-server)): the logins, every appraisal with its entries and proof files,
the review marks and the audit log.

## Install on the college server (beside the staff site)

```bash
cd /var/www && git clone https://github.com/Dharshanbala007/Hod-appraisals.git hod-appraisals
cd /var/www/hod-appraisals && npm install --omit=dev
```

Set up the [database](#database-on-the-server), then run `node server.js`. The first start creates any missing tables and prints the
logins it made. Stop it (Ctrl+C) and run it as a service, as the staff site is, for
example `pm2 start server.js --name hod-appraisals`.

Settings (environment variables, all optional):

| Setting | Default | |
|---|---|---|
| `PORT` | `3001` | |
| `UPLOADS_DIR` | `./UPLOADS` | holds only the key that signs the login cookies |

Check: `curl http://localhost:3001/healthz` must show `"ok":true` and the database name.

### The address: appraisal.nscet.org

It must be the **same server** as facultysa.nscet.org, because the staff appraisals are read from that site's folder.

1. DNS: add an `A` record `appraisal` → the server's public IP (the same IP as `facultysa`).
2. nginx: create `/etc/nginx/sites-available/appraisal.nscet.org` (port 3001, room for 10 MB proofs):
   ```nginx
   server {
       listen 80;
       server_name appraisal.nscet.org;
       client_max_body_size 12m;
       location / {
           proxy_pass http://127.0.0.1:3001;
           proxy_set_header Host $host;
           proxy_set_header X-Forwarded-Proto $scheme;
           proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       }
   }
   ```
   then switch it on:
   ```bash
   sudo ln -s /etc/nginx/sites-available/appraisal.nscet.org /etc/nginx/sites-enabled/ && sudo nginx -t && sudo systemctl reload nginx
   ```
3. HTTPS (once DNS points to the server): `sudo certbot --nginx -d appraisal.nscet.org`.

Open https://appraisal.nscet.org: the login page must appear. Logins then get a secure cookie over HTTPS by themselves.

## Database on the server

Do this once, before the first start. **Both sites use this one database** (the same `.env.local` settings go in
`/var/www/appraisal-web` too). The tables are in [`schema.sql`](schema.sql): `accounts`, `staff`, `appraisals`, `appraisal_sections`,
`appraisal_entries`, `files` (the proof files themselves), `review_marks`, `review_notes`, `audit_log` (the comments at its top say what
each holds). `db.js`, `public/config.js` and `schema.sql` are the same files in both repositories; the tests check that they match.

1. A database server. Check with `mysql --version`; if there is none, install MariaDB (MySQL-compatible):
   ```bash
   sudo apt update && sudo apt install -y mariadb-server && sudo systemctl enable --now mariadb
   ```
2. The database and a user for this site only. Open `sudo mysql` and run, with a strong password of your own instead of `CHANGE-ME`:
   ```sql
   CREATE DATABASE nscet_appraisal CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   CREATE USER 'appraisal'@'localhost' IDENTIFIED BY 'CHANGE-ME';
   GRANT ALL PRIVILEGES ON nscet_appraisal.* TO 'appraisal'@'localhost';
   FLUSH PRIVILEGES;
   EXIT;
   ```
3. The tables (the site also makes them itself on its first start; doing it here lets you check them first):
   ```bash
   cd /var/www/hod-appraisals && mysql -u appraisal -p nscet_appraisal < schema.sql
   ```
4. Tell the site where the database is: create `/var/www/hod-appraisals/.env.local` (never committed; keep it private with
   `chmod 600 .env.local`):
   ```
   DB_HOST=localhost
   DB_PORT=3306
   DB_USER=appraisal
   DB_PASSWORD=CHANGE-ME
   DB_NAME=nscet_appraisal
   ```
   A database on another machine also needs `DB_SSL=1` (a publicly trusted certificate, e.g. TiDB Cloud) or `DB_CA` (its own CA
   certificate, the PEM text), so the connection is encrypted and the server checked.
5. Start (or restart) the site. `curl http://localhost:3001/healthz` must now show the database, and the first start prints the
   logins it made.
6. Bring in the 2025-26 staff forms the staff site saved as files, once, from the staff site's folder (it only reads the files; safe to
   run again, a faculty code already in the database is skipped): `cd /var/www/appraisal-web && node db-import.js UPLOADS`.

Backups: the database only, since every proof file is inside it (`mysqldump -u appraisal -p nscet_appraisal > appraisal-$(date +%F).sql`).
Deleting a HoD / VP / Principal / officer appraisal (Super Admin) removes it from the database with its files; a deleted staff appraisal
is only marked and can be restored.

If the tables in `db.js` change, make the file again with `node db-setup.js --sql > schema.sql` (`node test.js` fails until they match).

## Logins

The first start makes one login per HoD and role, each with a **one-time password**; everyone chooses their own password at the first login.

| Username | One-time password |
|---|---|
| `hodcse`, `hodaids`, `hodit`, `hodeee`, `hodece`, `hodmech`, `hodcivil`, `hodsh` | `hod@nscet` |
| `vp`, `principal`, `secretary`, `po`, `pc`, `pc2`, `pc3`, `librarian`, `pd` | `<username>@nscet` (e.g. `principal@nscet`, `pc2@nscet`) |
| `admin` (Super Admin) | `admin@nscet` |

The **Super Admin** (`admin`) sees every appraisal, drafts too (view only), all dashboards and reports, reopens a submitted HoD / VP / Principal / officer form for correction, and manages the logins on the **Logins** page: add a login, give a new one-time password, disable / enable.

Or on the server, with the account command:

```bash
node accounts.js list
node accounts.js add hod CSE hodcse2 "Dr. A. Kumar"
node accounts.js reset hodcse
node accounts.js disable hodcse
```

## Tests

`node test.js` – scoring rules (2025-26 and 2026-27), logins, staff appraisals (their content checked untouched by the review), the review
chain, the own appraisals and the 2026-27 outcome, on the MySQL database `nscet_appraisal_test`, which it creates and drops (the MySQL user
in `.env.local` needs every right on it: `GRANT ALL PRIVILEGES ON nscet_appraisal_test.* TO 'appraisal'@'localhost';`).

While the forms are being validated, `FORMS_PREVIEW=1` (or a Render deploy) shows only the seven forms, filled in the browser and never saved;
there are no logins and no API on such a copy. On Render it is the service hod-appraisals, on the same TiDB Cloud database as the staff copy.
