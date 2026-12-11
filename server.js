// NSCET Appraisal – the site of the HoD, Vice Principal, Principal, Secretary, Placement Officer, Placement Co-ordinator, Librarian,
// Physical Director and Super Admin: a web of its own, beside the staff site (facultysa). Both sites share one MySQL database (db.js):
// logins, every appraisal (staff and leaders), its entries, every proof file and the review. Only the session key file is kept in UPLOADS.
require('./env.js');
const express = require('express'), multer = require('multer'), fs = require('fs'), path = require('path');
const { PDFDocument } = require('pdf-lib');
const C = require('./public/config.js');
const store = require('./db.js');
const Auth = require('./auth.js');

const ROOT = path.resolve(process.env.UPLOADS_DIR || path.join(__dirname, 'UPLOADS'));
fs.mkdirSync(ROOT, { recursive: true });
const MIME = ['application/pdf', 'image/jpeg', 'image/png'];
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: C.MAX_MB_ANY() * 1048576 + 1 }, fileFilter: (req, f, cb) => cb(null, MIME.includes(f.mimetype)) });

const str = (v, n = 500) => String(v ?? '').trim().slice(0, n);

// One typed value, checked against its field definition in config.js.
function cleanValue(f, raw) {
  const s = str(raw, 300);
  if (f.type === 'select') return f.options.some(o => o.l === s) ? s : '';
  if (f.type === 'period') return C.isPeriod(s) ? C.normPeriod(s) : (/^[0-9\- to]*$/i.test(s) ? s.slice(0, 30) : '');   // typed dates: valid periods are normalised, half-typed text is kept so nothing is lost
  if (f.type === 'number') { const n = parseFloat(s); return isNaN(n) ? '' : String(Math.min(Math.max(n, f.min ?? 0), f.max ?? 100000000)); }
  if (f.type === 'date') { const d = C.parseDate(s); return d ? `${C.pad(d.d)}-${C.pad(d.mo)}-${d.y}` : (/^[0-9-]*$/.test(s) ? s.slice(0, 10) : ''); }   // dd-mm-yyyy (half-typed kept)
  return s;
}

// One scored section of any form: only the rows, fields and choices it defines; files must already belong to the appraisal
// (have = store.fileMeta: their name, type and pages come from the database).
function cleanInd(ind, d, have) {
  let rows = (Array.isArray(d.rows) ? d.rows : []).slice(0, 60).map(r => {
    const g = ind.groups.find(x => x.id === r.g) || ind.groups[0], v = {};
    for (const f of g.fields) v[f.k] = cleanValue(f, (r.v || {})[f.k]);
    const m = r.file && have.get(String(r.file.stored));
    return { g: g.id, v, ...(m ? { file: { stored: String(r.file.stored), name: m.name, mime: m.mime, pages: m.pages } } : {}) };
  }).filter(C.started);                                      // blank rows are not stored
  rows = rows.filter((r, i) => !(ind.groups.find(g => g.id === r.g) || {}).single || rows.findIndex(x => x.g === r.g) === i);   // a one-row group keeps one row
  return { ...(d.removed === true ? { removed: true } : {}),                                 // "Remove section": nothing to claim, 0 marks (the entries stay saved, hidden, so it can be added back)
    ...(ind.gate ? { gate: d.gate === 'Yes' || d.gate === 'No' ? d.gate : '' } : {}),
    ...(ind.pick ? { pick: ind.pick.options.some(o => o.l === d.pick) ? d.pick : '' } : {}), rows };
}

const app = express();
app.use(express.json({ limit: '2mb' }));
app.use((req, res, next) => { res.set('X-Content-Type-Options', 'nosniff'); next(); });
// While the forms are being validated, the Render copy shows only the seven forms (preview.html, filled in the browser, nothing saved): no logins
// and no API there, as that copy is open to anyone (the first start's one-time passwords are in the README). Remove after validation.
if (process.env.RENDER || process.env.FORMS_PREVIEW) {
  app.get(['/', '/index.html'], (req, res) => res.redirect('/preview.html'));
  app.use('/api', (req, res) => res.status(404).json({ error: 'Only the form preview is open here.' }));
}
app.use(express.static(path.join(__dirname, 'public')));
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(e => { console.error(e); res.status(500).json({ error: 'Could not save or read the appraisal. Please try again.' }); });

// one proof file into an appraisal (any form): the size limit of its section; PDFs must be readable; the same file twice is kept once
async function storeUpload(req, res, appraisalId, inds) {
  if (!req.file) return res.status(400).json({ error: 'Only PDF, JPG or PNG files can be attached' });
  const sec = inds.find(i => i.code === req.body.code), limit = C.maxMB(sec);   // the size limit depends on the section
  if (req.file.size > limit * 1048576) return res.status(413).json({ error: `This file is ${(req.file.size / 1048576).toFixed(1)} MB. Files in ${sec ? sec.code : 'this section'} can be at most ${limit} MB.` });
  const name = str(Buffer.from(req.file.originalname, 'latin1').toString('utf8'), 200);   // multipart names arrive as latin1; restore UTF-8 (en dash, Tamil, accents)
  // Every PDF must be readable, so reject protected or unreadable ones now (the owner can fix it on the spot).
  let pages = 1;
  if (req.file.mimetype === 'application/pdf') try { pages = (await PDFDocument.load(req.file.buffer)).getPageCount(); } catch (e) {
    return res.status(400).json({ error: /encrypt/i.test(e.message)
      ? 'This PDF is password-protected or locked, so it cannot be added to the report. Open it, choose Print → Save as PDF to make an unprotected copy, and upload that.'
      : 'This PDF could not be read. Open it, choose Print → Save as PDF to re-save it, and upload that.' });
  }
  res.json(await store.addFile(appraisalId, { name, mime: req.file.mimetype, pages, buffer: req.file.buffer }));
}
// a proof of an appraisal, from the database
async function sendProof(res, appraisalId, stored) {
  const f = await store.fileOf(appraisalId, stored);
  if (!f) return res.status(404).end();
  res.type(f.mime).set('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(f.name)}`).send(f.content);
}

// ---- logins: HoD, Vice Principal, Principal, Secretary, Placement Officer, Placement Co-ordinator, Librarian, Physical Director (accounts)
const sess = Auth.sessions(ROOT);
const person = a => ({ username: a.username, name: a.name, role: a.role, roleName: C.ROLES[a.role], dept: a.dept || '', mustChange: !!a.must_change });
// who is logged in: the signed cookie, checked against the database every time (a disabled or changed login stops working at once)
async function userOf(req) {
  const s = sess.read(req), a = s && await store.findAccount(s.username);
  return a && a.active && a.role === s.role ? person(a) : null;
}
app.post('/api/login', wrap(async (req, res) => {
  const username = str(req.body.username, 40), password = String(req.body.password ?? '');
  if (!username || !password) return res.status(400).json({ error: 'Enter your username and password.' });
  if (Auth.locked(username)) return res.status(429).json({ error: 'Too many wrong attempts. Please wait 10 minutes, then try again.' });
  const a = await store.findAccount(username);
  if (!a || !a.active || !(await Auth.check(password, a.password_hash))) { Auth.failed(username); return res.status(401).json({ error: 'Username or password is wrong.' }); }
  Auth.forgive(username); sess.start(req, res, a); await store.audit(a.username, 'login', null);
  res.json(person(a));
}));
// choose a new password: required after logging in with a one-time password (nothing else opens until then); otherwise the current one is asked again
app.post('/api/password', wrap(async (req, res) => {
  const u = await userOf(req); if (!u) return res.status(401).json({ error: 'Please log in.', login: true });
  const a = await store.findAccount(u.username), pw = String(req.body.password ?? '');
  if (!u.mustChange) {
    if (Auth.locked(u.username)) return res.status(429).json({ error: 'Too many wrong attempts. Please wait 10 minutes, then try again.' });
    if (!(await Auth.check(String(req.body.current ?? ''), a.password_hash))) { Auth.failed(u.username); return res.status(400).json({ error: 'Your current password is wrong.' }); }
  }
  if (pw.length < 8 || pw.length > 100) return res.status(400).json({ error: 'The new password must have 8 to 100 characters.' });
  if (await Auth.check(pw, a.password_hash)) return res.status(400).json({ error: 'Choose a password different from the one you have now.' });
  await store.setPassword(a.username, await Auth.hash(pw), false); await store.audit(a.username, 'password changed', null);
  res.json({ ...u, mustChange: false });
}));
app.post('/api/logout', (req, res) => { sess.end(req, res); res.json({ ok: true }); });
app.get('/api/me', wrap(async (req, res) => { const u = await userOf(req); u ? res.json(u) : res.status(401).json({ error: 'Please log in.', login: true }); }));

// the install steps and the tests wait for this: it answers only when the database can be reached
app.get('/healthz', async (req, res) => {
  try { await store.ping(); res.json({ ok: true, storage: store.where() }); }
  catch (e) { res.status(503).json({ ok: false, error: 'The database cannot be reached: ' + e.message }); }
});

// the pages behind the logins: each role's own appraisal, and the review (roles.js)
require('./roles.js')(app, { store, userOf, wrap, str, cleanValue, cleanInd, storeUpload, sendProof, upload });

app.use((err, req, res, next) => { // body-parse and upload-limit errors: friendly JSON instead of an HTML error page
  if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: `File too large (the largest allowed is ${C.MAX_MB_ANY()} MB)` });
  if (err.status && err.status < 500) return res.status(err.status).json({ error: 'Bad request' });
  console.error(err); res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

// the tables and the first logins on every start (each safe to repeat)
if (require.main === module) (async () => {
  await store.setup();
  const made = await Auth.seedLogins(store);
  if (made.length) console.log('Logins added with one-time passwords: ' + made.join(', '));
  app.listen(process.env.PORT || 3001, () => console.log(`http://localhost:${process.env.PORT || 3001}  (${store.where()})`));
})().catch(e => { console.error('Could not start:', e.message); process.exit(1); });
module.exports = { app };
