// The one MySQL database of both sites: the staff site (staff fill their appraisal with their faculty code) and the leaders' site (logins:
// HoD, Vice Principal, Principal, Secretary, officers, Super Admin). The SAME FILE is in both repositories (the tests compare them).
// Settings in .env.local: DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME (MySQL 8+, MariaDB 10.5+ or TiDB), and for a server on another
// machine, so the connection is encrypted and the server checked: DB_SSL=1 (a certificate from a public authority, e.g. TiDB Cloud) or
// DB_CA = the server's own CA certificate (the PEM text; \n may stand for the line breaks, e.g. Aiven).
//
//   accounts            the logins
//   staff               one row per faculty member (faculty code, name, designation, department)
//   appraisals          one row per appraisal (staff: per faculty code and period; leaders: per login and year), its status and totals
//   appraisal_sections  per appraisal and section: removed / Yes-No answer / chosen status, and the self marks
//   appraisal_entries   per appraisal and section, one row per entry typed (its fields as JSON) and the proof file it carries
//   files               every proof file itself (the bytes), with its name, type, size, pages and SHA-256
//   review_marks        the marks and remark of each reviewer level per section ('overall' = the overall remark)
//   review_notes        the reviewer's checks (Yes / No + comment), the HoD's confirmation of the mandatory items ('gate:<key>')
//   audit_log           who did what and when
//
// The pages work with a form as one object (p1, ind: { code: { rows: [...] } }, ...): load builds it from these tables and save() writes it
// back into them, in one transaction.
require('./env.js');
const crypto = require('crypto');
const C = require('./public/config.js');

const NAME = () => process.env.DB_NAME || 'nscet_appraisal';
// the connection settings (the tests use them too). A server on another machine (DB_SSL or DB_CA set): TLS 1.2+, its certificate and host
// name checked (against DB_CA when given, else the public authorities). On this machine: plain TCP, and the server's public key (needed by MySQL 8+'s first caching_sha2_password login) may be
// fetched, as there is no network on the way where it could be swapped.
const OPTS = () => ({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306), user: process.env.DB_USER, password: process.env.DB_PASSWORD,
  ...(process.env.DB_SSL || process.env.DB_CA ? { ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true, ...(process.env.DB_CA ? { ca: process.env.DB_CA.replace(/\\n/g, '\n') } : {}) } } : {}),
  allowPublicKeyRetrieval: ['127.0.0.1', 'localhost', '::1'].includes(process.env.DB_HOST) });
let pool;
function db() {
  if (pool) return pool;
  if (!process.env.DB_HOST) throw new Error('DB_HOST is not set: put the MySQL settings in .env.local (see README).');
  pool = require('mysql2/promise').createPool({ ...OPTS(), database: NAME(), charset: 'utf8mb4', timezone: 'Z', connectionLimit: 10 });
  pool.pool.on('connection', c => {
    c.query("SET time_zone = '+00:00'");   // every time in the database is UTC
    // TiDB keeps a row under 6 MB unless told otherwise; proofs may be 10 MB. MySQL has no such setting: its error is ignored.
    c.query('SET SESSION tidb_txn_entry_size_limit = 16777216', () => {});
  });
  return pool;
}
// one query, prepared statements only (no SQL is ever built from typed text); SELECT -> rows, anything else -> { affectedRows, insertId }
const q = async (sql, params = [], c = null) => (await (c || db()).execute(sql, params))[0];
async function tx(fn) {   // fn(connection) inside one transaction
  const c = await db().getConnection();
  try { await c.beginTransaction(); const r = await fn(c); await c.commit(); return r; } catch (e) { await c.rollback().catch(() => {}); throw e; } finally { c.release(); }
}
const stamp = d => new Date(d).toISOString().slice(0, 19).replace('T', ' ');           // 'YYYY-MM-DD HH:MM:SS' (UTC)
const iso = d => (d ? new Date(d).toISOString() : null);
const json = v => (v == null ? null : typeof v === 'string' ? JSON.parse(v) : v);   // MySQL gives JSON parsed, MariaDB as text
const list = a => a.map(x => `'${x}'`).join(', ');
const num = v => (v == null ? null : Number(v));
const ROLES = Object.keys(C.ROLES);

// ---- tables
const T = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS accounts (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, username VARCHAR(40) NOT NULL, name VARCHAR(100) NOT NULL,
    role ENUM(${list(ROLES)}) NOT NULL, dept VARCHAR(10) NULL, password_hash VARCHAR(255) NOT NULL, active TINYINT(1) NOT NULL DEFAULT 1, must_change TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE KEY username (username)) ${T}`,
  `CREATE TABLE IF NOT EXISTS staff (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, code VARCHAR(10) NOT NULL, name VARCHAR(100) NOT NULL DEFAULT '',
    designation VARCHAR(100) NOT NULL DEFAULT '', dept VARCHAR(10) NOT NULL DEFAULT '', created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE KEY code (code), KEY by_dept (dept)) ${T}`,
  `CREATE TABLE IF NOT EXISTS appraisals (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, kind ENUM(${list(C.KINDS)}) NOT NULL, owner VARCHAR(40) NOT NULL,
    staff_id INT UNSIGNED NULL, account_id INT UNSIGNED NULL, year CHAR(7) NOT NULL, term VARCHAR(2) NOT NULL DEFAULT '', template VARCHAR(10) NOT NULL DEFAULT '',
    name VARCHAR(100) NOT NULL DEFAULT '', designation VARCHAR(100) NOT NULL DEFAULT '', dept VARCHAR(10) NOT NULL DEFAULT '', details JSON NULL,
    declared TINYINT(1) NOT NULL DEFAULT 0, status ENUM('draft','submitted','proceeded','finalised') NOT NULL DEFAULT 'draft',
    self_total DECIMAL(6,2) NULL, final_total DECIMAL(6,2) NULL, outcome VARCHAR(20) NULL, submitted_at DATETIME NULL, proceeded_at DATETIME NULL, proceeded_by VARCHAR(40) NULL,
    finalised_at DATETIME NULL, finalised_by VARCHAR(40) NULL, recorded TINYINT(1) NOT NULL DEFAULT 0, removed_at DATETIME NULL, removed_by VARCHAR(40) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY one_per_period (kind, owner, year, term), KEY by_dept (dept, kind), KEY by_period (year, term),
    CONSTRAINT fk_appraisal_staff FOREIGN KEY (staff_id) REFERENCES staff (id) ON DELETE SET NULL,
    CONSTRAINT fk_appraisal_account FOREIGN KEY (account_id) REFERENCES accounts (id) ON DELETE SET NULL) ${T}`,
  `CREATE TABLE IF NOT EXISTS appraisal_sections (appraisal_id INT UNSIGNED NOT NULL, code VARCHAR(10) NOT NULL, removed TINYINT(1) NOT NULL DEFAULT 0,
    gate VARCHAR(3) NULL, pick VARCHAR(300) NULL, self_marks DECIMAL(6,2) NOT NULL DEFAULT 0, PRIMARY KEY (appraisal_id, code),
    CONSTRAINT fk_section_appraisal FOREIGN KEY (appraisal_id) REFERENCES appraisals (id) ON DELETE CASCADE) ${T}`,
  `CREATE TABLE IF NOT EXISTS files (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, appraisal_id INT UNSIGNED NOT NULL, name VARCHAR(200) NOT NULL, mime VARCHAR(40) NOT NULL,
    size INT UNSIGNED NOT NULL, pages SMALLINT UNSIGNED NOT NULL DEFAULT 1, sha256 CHAR(64) NOT NULL, content LONGBLOB NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, KEY by_appraisal (appraisal_id, sha256),
    CONSTRAINT fk_file_appraisal FOREIGN KEY (appraisal_id) REFERENCES appraisals (id) ON DELETE CASCADE) ${T}`,
  `CREATE TABLE IF NOT EXISTS appraisal_entries (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, appraisal_id INT UNSIGNED NOT NULL, code VARCHAR(10) NOT NULL,
    grp VARCHAR(20) NOT NULL, pos SMALLINT UNSIGNED NOT NULL, fields JSON NOT NULL, file_id INT UNSIGNED NULL, KEY by_section (appraisal_id, code, pos),
    CONSTRAINT fk_entry_appraisal FOREIGN KEY (appraisal_id) REFERENCES appraisals (id) ON DELETE CASCADE,
    CONSTRAINT fk_entry_file FOREIGN KEY (file_id) REFERENCES files (id) ON DELETE SET NULL) ${T}`,
  `CREATE TABLE IF NOT EXISTS review_marks (appraisal_id INT UNSIGNED NOT NULL, stage ENUM(${list(C.LEVELS)}) NOT NULL, section VARCHAR(10) NOT NULL,
    marks DECIMAL(6,2) NULL, remark TEXT NULL, updated_by VARCHAR(40) NOT NULL, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (appraisal_id, stage, section), CONSTRAINT fk_marks_appraisal FOREIGN KEY (appraisal_id) REFERENCES appraisals (id) ON DELETE CASCADE) ${T}`,
  `CREATE TABLE IF NOT EXISTS review_notes (appraisal_id INT UNSIGNED NOT NULL, note_key VARCHAR(40) NOT NULL, answer ENUM('Yes','No') NULL, text TEXT NULL,
    updated_by VARCHAR(40) NOT NULL, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (appraisal_id, note_key),
    CONSTRAINT fk_notes_appraisal FOREIGN KEY (appraisal_id) REFERENCES appraisals (id) ON DELETE CASCADE) ${T}`,
  `CREATE TABLE IF NOT EXISTS audit_log (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, who VARCHAR(40) NOT NULL,
    action VARCHAR(40) NOT NULL, appraisal_id INT UNSIGNED NULL, detail TEXT NULL, KEY by_appraisal (appraisal_id)) ${T}`,
];
const setup = async () => { for (const s of SCHEMA) await db().query(s); };   // safe to run again: existing tables and data are kept

// ---- a form: the tables -> one object, and back
const HEAD = 'id, kind, owner, year, term, template, name, designation, dept, details, declared, status, self_total, final_total, outcome, submitted_at, recorded, removed_at';
function build(a, secs, ents) {
  const data = { ...(json(a.details) || {}), ind: {}, declared: !!a.declared };
  if (a.template) data.tpl = a.template;
  if (a.submitted_at) data.submitted = { at: iso(a.submitted_at) };
  if (a.recorded) data.recorded = true;
  for (const s of secs) data.ind[s.code] = { ...(s.removed ? { removed: true } : {}), ...(s.gate != null ? { gate: s.gate } : {}), ...(s.pick != null ? { pick: s.pick } : {}), rows: [] };
  for (const e of ents) (data.ind[e.code] = data.ind[e.code] || { rows: [] }).rows.push({ g: e.grp, v: json(e.fields) || {},
    ...(e.file_id ? { file: { stored: String(e.file_id), name: e.fname, mime: e.mime, pages: e.pages } } : {}) });
  return { id: a.id, kind: a.kind, owner: a.owner, year: a.year, term: a.term, tpl: a.template, status: a.status, dept: a.dept, name: a.name,
    designation: a.designation, removed: !!a.removed_at, self: num(a.self_total), final: num(a.final_total), outcome: a.outcome, data };
}
const ENTRIES = 'SELECT e.appraisal_id, e.code, e.grp, e.fields, e.file_id, f.name AS fname, f.mime, f.pages FROM appraisal_entries e LEFT JOIN files f ON f.id = e.file_id';
// several appraisals with their content (3 queries whatever their number)
async function loadMany(heads) {
  if (!heads.length) return [];
  const ids = heads.map(a => a.id), ph = ids.map(() => '?').join(', ');
  const secs = await q(`SELECT * FROM appraisal_sections WHERE appraisal_id IN (${ph})`, ids), ents = await q(`${ENTRIES} WHERE e.appraisal_id IN (${ph}) ORDER BY e.appraisal_id, e.code, e.pos`, ids);
  return heads.map(a => build(a, secs.filter(s => s.appraisal_id === a.id), ents.filter(e => e.appraisal_id === a.id)));
}
const one = async (where, params) => (await loadMany(await q(`SELECT ${HEAD} FROM appraisals WHERE ${where}`, params)))[0] || null;
const byId = id => one('id = ?', [id]);
// one appraisal (owner = faculty code or username, upper / lower case alike); term = '' (whole year) or S1 / S2
const find = (kind, owner, year, term = '') => one('kind = ? AND owner = ? AND year = ? AND term = ?', [kind, owner, year, term]);
// every appraisal of a kind with content (the dashboards); year / term narrow it to one period
async function all(kind, { year = null, term = null } = {}) {
  const w = ['kind = ?'], p = [kind];
  if (year) { w.push('year = ?'); p.push(year); }
  if (year && term != null) { w.push('term = ?'); p.push(term); }
  return loadMany(await q(`SELECT ${HEAD} FROM appraisals WHERE ${w.join(' AND ')} ORDER BY dept, owner, term`, p));
}

const formOf = (kind, data) => (kind === 'staff' ? C.indOf(data) : require('./public/forms.js').FORMS[kind].ind);   // the sections of a form
// save the form content into the tables, in one transaction (the appraisal row is locked, so two saves at once never mix). A reviewed status
// (proceeded / finalised) is never lowered by a save. The files must already belong to this appraisal (the pages check that).
async function save(row, data) {
  const full = { ...data, tpl: row.tpl }, t = C.totals(full, formOf(row.kind, full)), p1 = data.p1 || {};
  const { ind = {}, declared, submitted, recorded, tpl, ...details } = data;
  await tx(async c => {
    await q('SELECT id FROM appraisals WHERE id = ? FOR UPDATE', [row.id], c);
    await q(`UPDATE appraisals SET details = ?, declared = ?, name = ?, designation = ?, dept = ?, self_total = ?, recorded = ?, submitted_at = ?, updated_at = ?,
        status = CASE WHEN ? = 0 THEN 'draft' WHEN status IN ('proceeded', 'finalised') THEN status ELSE 'submitted' END WHERE id = ?`,
    [JSON.stringify(details), declared ? 1 : 0, String(p1.name || '').slice(0, 100), String(p1.designation || '').slice(0, 100), String(p1.dept || '').slice(0, 10),
      t.self, recorded ? 1 : 0, submitted ? stamp(submitted.at) : null, stamp(Date.now()), submitted ? 1 : 0, row.id], c);
    await q('DELETE FROM appraisal_entries WHERE appraisal_id = ?', [row.id], c);
    await q('DELETE FROM appraisal_sections WHERE appraisal_id = ?', [row.id], c);
    for (const [code, d] of Object.entries(ind)) {
      await q('INSERT INTO appraisal_sections (appraisal_id, code, removed, gate, pick, self_marks) VALUES (?, ?, ?, ?, ?, ?)',
        [row.id, code, d.removed ? 1 : 0, d.gate ?? null, d.pick ?? null, (t.rows[code] || { self: 0 }).self], c);
      let pos = 0;
      for (const r of d.rows || []) await q('INSERT INTO appraisal_entries (appraisal_id, code, grp, pos, fields, file_id) VALUES (?, ?, ?, ?, ?, ?)',
        [row.id, code, r.g, pos++, JSON.stringify(r.v || {}), r.file ? Number(r.file.stored) : null], c);
    }
  });
  await refresh(row.id);
}
// a new appraisal (two requests racing for the same one: the second gets the first). staff = { code, name, designation, dept } for a staff
// appraisal (its staff row is made or updated); accountId for a leader's own.
async function create({ kind, owner, year, term = '', tpl = '', data, staff = null, accountId = null }) {
  let staffId = null;
  if (staff) {
    await q('INSERT INTO staff (code, name, designation, dept) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE name = VALUES(name), designation = VALUES(designation), dept = VALUES(dept), updated_at = CURRENT_TIMESTAMP',
      [staff.code, staff.name || '', staff.designation || '', staff.dept || '']);
    staffId = (await q('SELECT id FROM staff WHERE code = ?', [staff.code]))[0].id;
  }
  const r = await q('INSERT INTO appraisals (kind, owner, staff_id, account_id, year, term, template) VALUES (?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE id = id',
    [kind, owner, staffId, accountId, year, term, tpl]);
  const row = await find(kind, owner, year, term);
  if (r.affectedRows === 1) { await save(row, data); return find(kind, owner, year, term); }
  return row;
}

// ---- proof files (the bytes are in the files table)
// a file of an appraisal; the same file again (same bytes and name: chosen twice, or after a failed save) gives the copy already there (its time
// renewed, so a save running now does not drop it as unused). The same bytes under another name are another file: each entry keeps its own name.
async function addFile(appraisalId, { name, mime, pages, buffer }) {
  const sha = crypto.createHash('sha256').update(buffer).digest('hex');
  const [same] = await q('SELECT id FROM files WHERE appraisal_id = ? AND sha256 = ? AND name = ? COLLATE utf8mb4_bin LIMIT 1', [appraisalId, sha, name]);
  if (same) { await q('UPDATE files SET created_at = ? WHERE id = ?', [stamp(Date.now()), same.id]); return { stored: String(same.id), name, mime, pages }; }
  const r = await q('INSERT INTO files (appraisal_id, name, mime, size, pages, sha256, content, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [appraisalId, name, mime, buffer.length, pages, sha, buffer, stamp(Date.now())]);
  return { stored: String(r.insertId), name, mime, pages };
}
// the files of an appraisal without their bytes: Map(stored -> { name, mime, pages })
const fileMeta = async appraisalId => new Map((await q('SELECT id, name, mime, pages FROM files WHERE appraisal_id = ?', [appraisalId])).map(f => [String(f.id), f]));
// one file of an appraisal with its bytes (null when it is not one of its files)
const fileOf = async (appraisalId, stored) => (/^\d+$/.test(String(stored)) ? (await q('SELECT id, name, mime, content FROM files WHERE id = ? AND appraisal_id = ?', [Number(stored), appraisalId]))[0] || null : null);
// files no entry refers to any more, older than 10 minutes (a file just uploaded is never lost to a save racing it)
const dropUnusedFiles = appraisalId => q(`DELETE f FROM files f LEFT JOIN appraisal_entries e ON e.file_id = f.id
  WHERE f.appraisal_id = ? AND e.id IS NULL AND f.created_at < ?`, [appraisalId, stamp(Date.now() - 600000)]);

// ---- the lists of the review screens (no form content). year / term: the staff forms of that term and the leaders' forms of that year
const LIST = 'SELECT id, kind, owner, name, designation, dept, year, term, template, status, self_total, final_total, outcome FROM appraisals';
function listOf(kinds, { dept = null, year = null, term = null } = {}) {
  const w = [`kind IN (${kinds.map(() => '?').join(', ')})`, 'removed_at IS NULL'], p = [...kinds];
  if (dept) { w.push('dept = ?'); p.push(dept); }
  if (year) { w.push('year = ?'); p.push(year); }
  if (year && term != null) { w.push("term IN (?, '')"); p.push(term); }
  return q(`${LIST} WHERE ${w.join(' AND ')} ORDER BY kind, dept, name, term`, p);
}
// the totals of each staff member in a year per term, submitted ones only: { code: { S1: 72, S2: 80 } } (the final when reviewed, else the self)
async function finalsOf(year) {
  const out = {};
  for (const r of await q("SELECT owner, term, COALESCE(final_total, self_total) AS t FROM appraisals WHERE kind = 'staff' AND year = ? AND status <> 'draft' AND removed_at IS NULL", [year]))
    (out[r.owner.toUpperCase()] = out[r.owner.toUpperCase()] || {})[r.term] = num(r.t);
  return out;
}
const setStatus = (id, status, by) => q(`UPDATE appraisals SET status = ?, ${status === 'proceeded' ? 'proceeded_at = ?, proceeded_by = ?' : 'finalised_at = ?, finalised_by = ?'}, updated_at = ? WHERE id = ?`,
  [status, stamp(Date.now()), by, stamp(Date.now()), id]);
// the final total and (2026-27 staff forms) the outcome band, from the form, the reviewers' marks and the HoD's confirmations
async function refresh(id) {
  const row = await byId(id); if (!row) return;
  const full = { ...row.data, ...(await levels(id)) }, o = row.kind === 'staff' ? C.outcome(full, await notesMap(id)) : null;
  await q('UPDATE appraisals SET final_total = ?, outcome = ? WHERE id = ?', [C.totals(full, formOf(row.kind, full)).final, o ? o.band : null, id]);
}
// deleted by the Super Admin: a staff appraisal stays in the table, marked (restore = unmark); any other is taken out with all it holds
const setRemoved = (id, by) => q('UPDATE appraisals SET removed_at = ?, removed_by = ? WHERE id = ?', [by ? stamp(Date.now()) : null, by || null, id]);
const drop = id => q('DELETE FROM appraisals WHERE id = ?', [id]);
const removedList = () => q('SELECT id, kind, owner, name, designation, dept, year, term, status, removed_at, removed_by FROM appraisals WHERE removed_at IS NOT NULL ORDER BY removed_at DESC');

// ---- review: marks and remarks of each level per section, and notes as key -> Yes/No + text
const marksOf = id => q('SELECT stage, section, marks, remark, updated_by, updated_at FROM review_marks WHERE appraisal_id = ?', [id]);
// the reviewers' marks by level, as the totals expect them: { hod: { ind: { A1: { marks, remark, by, at } }, overall } ... }
async function levels(id) {
  const out = {};
  for (const m of await marksOf(id)) {
    const L = out[m.stage] = out[m.stage] || { ind: {}, overall: null };
    if (m.section === 'overall') L.overall = { remark: m.remark || '', by: m.updated_by, at: iso(m.updated_at) };
    else L.ind[m.section] = { marks: num(m.marks), remark: m.remark || '', by: m.updated_by, at: iso(m.updated_at) };
  }
  return out;
}
const setMark = (id, stage, section, marks, remark, by) => q(`INSERT INTO review_marks (appraisal_id, stage, section, marks, remark, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
  ON DUPLICATE KEY UPDATE marks = VALUES(marks), remark = VALUES(remark), updated_by = VALUES(updated_by), updated_at = VALUES(updated_at)`, [id, stage, section, marks, remark, by, stamp(Date.now())]);
const clearMark = (id, stage, section) => q('DELETE FROM review_marks WHERE appraisal_id = ? AND stage = ? AND section = ?', [id, stage, section]);
const notesOf = id => q('SELECT note_key, answer, text, updated_by, updated_at FROM review_notes WHERE appraisal_id = ?', [id]);
const notesMap = async id => Object.fromEntries((await notesOf(id)).map(n => [n.note_key, { answer: n.answer || '', text: n.text || '', by: n.updated_by, at: iso(n.updated_at) }]));
const setNote = (id, key, answer, text, by) => q(`INSERT INTO review_notes (appraisal_id, note_key, answer, text, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?)
  ON DUPLICATE KEY UPDATE answer = VALUES(answer), text = VALUES(text), updated_by = VALUES(updated_by), updated_at = VALUES(updated_at)`, [id, key, answer, text, by, stamp(Date.now())]);
const auditOf = id => q('SELECT at, who, action, detail FROM audit_log WHERE appraisal_id = ? ORDER BY id', [id]);

// ---- accounts. A password set by the administrator (or made on the first start) is a one-time password: must_change = 1 until the owner chooses their own.
const findAccount = async username => (await q('SELECT * FROM accounts WHERE username = ?', [username]))[0] || null;
const listAccounts = () => q('SELECT username, name, role, dept, active, must_change FROM accounts ORDER BY role, dept, username');
const addAccount = ({ username, name, role, dept, passwordHash }) => q('INSERT INTO accounts (username, name, role, dept, password_hash, must_change) VALUES (?, ?, ?, ?, ?, 1)', [username, name, role, dept || null, passwordHash]);
const setPassword = (username, passwordHash, mustChange) => q('UPDATE accounts SET password_hash = ?, must_change = ? WHERE username = ?', [passwordHash, mustChange ? 1 : 0, username]);
const hasRole = async (role, dept) => (await q(dept ? 'SELECT username FROM accounts WHERE role = ? AND dept = ?' : 'SELECT username FROM accounts WHERE role = ?', dept ? [role, dept] : [role])).length > 0;
const setActive = (username, active) => q('UPDATE accounts SET active = ? WHERE username = ?', [active ? 1 : 0, username]);
const activeHod = async dept => (await q("SELECT username FROM accounts WHERE role = 'hod' AND dept = ? AND active = 1", [dept]))[0] || null;

const audit = (who, action, appraisalId, detail = '') => q('INSERT INTO audit_log (who, action, appraisal_id, detail) VALUES (?, ?, ?, ?)', [who, action, appraisalId ?? null, detail]);
const ping = () => q('SELECT 1 AS ok');
const close = async () => { if (pool) { const p = pool; pool = null; await p.end(); } };
const where = () => `MySQL database "${NAME()}" on ${process.env.DB_HOST}`;

module.exports = { OPTS, SCHEMA, setup, q, find, all, byId, save, create, addFile, fileMeta, fileOf, dropUnusedFiles, listOf, finalsOf, setStatus, refresh,
  setRemoved, drop, removedList, marksOf, levels, setMark, clearMark, notesOf, notesMap, setNote, auditOf, findAccount, listAccounts, addAccount, setPassword, hasRole,
  setActive, activeHod, audit, ping, close, where };
