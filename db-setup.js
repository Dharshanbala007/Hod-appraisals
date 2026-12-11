// Creates the appraisal tables in the MySQL database set in .env.local (run on the server by the administrator):  node db-setup.js
// The database and its user are created first by the database administrator. Safe to run again: existing tables and data are kept.
// The site also creates the tables by itself when it starts.
//     node db-setup.js --sql > schema.sql      writes schema.sql: the same MySQL / MariaDB tables as SQL, for the database administrator
const db = require('./db.js');
const HEAD = `-- NSCET Appraisal (the staff site and the leaders' site share this database): the MySQL 8+ / MariaDB 10.5+ tables.
-- Made from db.js by  node db-setup.js --sql > schema.sql  (do not edit by hand: the test checks that they match).
-- Run once in the site's database (see README):   mysql -u appraisal -p nscet_appraisal < schema.sql
-- The site also creates these tables itself when it starts. Safe to run again: existing tables and data are kept.
--   accounts            the logins (HoD per department, VP, Principal, Secretary, officers, Super Admin)
--   staff               one row per faculty member (faculty code, name, designation, department)
--   appraisals          one row per appraisal (staff: per faculty code and period; leaders: per login and year), status, totals, outcome
--   appraisal_sections  per appraisal and section: removed / Yes-No answer / chosen status, self marks
--   appraisal_entries   one row per entry typed (its fields as JSON) and the proof file it carries
--   files               every proof file (the bytes), with its name, type, size, pages and SHA-256
--   review_marks        the marks and remark of each reviewer level per section; 'overall' = overall remark
--   review_notes        the reviewer's checks and the HoD's confirmation of the mandatory items
--   audit_log           who did what and when (logins, marks changed, Proceed, Finalise, submissions)
`;
if (process.argv[2] === '--sql') process.stdout.write(HEAD + db.SCHEMA.map(s => `\n${s.replace(/\n\s+/g, '\n  ')};\n`).join(''));
else (async () => {
  try { await db.setup(); console.log(`The tables are ready in the ${db.where()}.`); }
  catch (e) { console.error('Could not set up the database:', e.message); process.exitCode = 1; }
  finally { await db.close(); }
})();
