// The pages behind the logins:
//   /api/my/...      each role's own appraisal (HoD, Vice Principal, Principal, Placement Officer, Placement Co-ordinator, Librarian, Physical Director)
//   /api/review/...  the review of appraisals by the HoD, Vice Principal, Principal and Secretary (who may do what: auth.can)
// Reviewers' marks and remarks are kept per level (review_marks); the appraisee never sees them. Every change is written to the audit log.
const C = require('./public/config.js'), { FORMS } = require('./public/forms.js'), Auth = require('./auth.js'), { buildReport } = require('./report.js'), Dash = require('./dashboard.js'), { buildDashboard } = require('./dashpdf.js');

module.exports = function roles(app, h) {
  const { store, userOf, wrap, str, cleanValue, cleanInd, storeUpload, sendProof, upload } = h;
  const LOCKED = { error: 'This appraisal has already been submitted. It is locked and cannot be changed.' };
  // the form of an appraisal: a staff form follows its period and designation (data.tpl), a leader's form is in forms.js
  const formOf = (kind, data = {}) => (kind === 'staff' ? { kind: 'staff', ind: C.indOf(data), domains: C.domainsOf(data) } : FORMS[kind]);
  // the period a list, report or dashboard shows (?p=2026-27-S1): the staff forms of that period and the leaders' forms of its year
  const periodOf = p => C.periodById(p) || C.PERIODS[0];

  const who = wrap(async (req, res, next) => {
    const u = await userOf(req); if (!u) return res.status(401).json({ error: 'Please log in.', login: true });
    if (u.mustChange) return res.status(403).json({ error: 'Choose your own password first (you logged in with a one-time password).', change: true });
    req.user = u; next();
  });

  // ================= own appraisal
  const terms = form => (form.period === 'semester' ? ['S1', 'S2'] : ['']);
  const termOf = p => (p === 'S1' || p === 'S2' ? p : p === 'year' ? '' : null);
  const mine = wrap(async (req, res, next) => {
    const form = FORMS[req.user.role], term = termOf(req.params.term);
    if (!form) return res.status(403).json({ error: 'This login has no appraisal form of its own.' });
    if (term === null || !terms(form).includes(term)) return res.status(404).json({ error: 'No such appraisal period.' });
    req.form = form; req.term = term; req.row = await store.find(form.kind, req.user.username, C.YEAR, term);
    next();
  });
  // Keep only what the form defines (Part I, scored sections, annexure tables, self-review, declaration).
  async function cleanFor(form, b, row) {
    b = b || {}; const p = b.p1 || {}, have = row ? await store.fileMeta(row.id) : new Map(), out = { p1: {}, ind: {}, tables: {}, self: {}, declared: !!b.declared };
    for (const f of form.p1) out.p1[f.k] = f.value ? f.value : f.type === 'select' ? (f.options.includes(str(p[f.k])) ? str(p[f.k]) : '') : f.type ? cleanValue(f, p[f.k]) : str(p[f.k], f.long ? 1000 : 200);
    for (const ind of form.ind) out.ind[ind.code] = cleanInd(ind, (b.ind || {})[ind.code] || {}, have);
    for (const t of form.tables || []) out.tables[t.id] = (Array.isArray((b.tables || {})[t.id]) ? b.tables[t.id] : []).slice(0, 60)
      .map(r => Object.fromEntries(t.columns.map(([k]) => [k, str((r || {})[k], 300)]))).filter(r => Object.values(r).some(Boolean));
    for (const [k] of form.selfReview || []) out.self[k] = str((b.self || {})[k], 2000);
    return out;
  }
  app.get('/api/my', who, wrap(async (req, res) => {
    const form = FORMS[req.user.role];
    if (!form) return res.json({ user: req.user, form: null, items: [] });
    const items = [];
    for (const t of terms(form)) { const r = await store.find(form.kind, req.user.username, C.YEAR, t); items.push({ term: t || 'year', status: r ? r.status : 'not started', self: r ? C.totals(r.data, form.ind).self : null }); }
    res.json({ user: req.user, form: { kind: form.kind, title: form.title, period: form.period }, items });
  }));
  app.post('/api/my/:term/open', who, mine, wrap(async (req, res) => {
    if (!req.row) {
      const u = req.user, acc = await store.findAccount(u.username);
      const p1 = { name: u.name, ...(u.dept ? { dept: u.dept } : {}), ...(req.form.kind === 'hod' ? { designation: 'Head of the Department' } : {}) };
      req.row = await store.create({ kind: req.form.kind, owner: u.username, year: C.YEAR, term: req.term, accountId: acc ? acc.id : null, data: await cleanFor(req.form, { p1 }, null) });
    }
    res.json({ ok: true, term: req.params.term });
  }));
  app.get('/api/my/:term', who, mine, (req, res) => (req.row ? res.json({ kind: req.row.kind, term: req.params.term, status: req.row.status, data: req.row.data }) : res.status(404).json({ error: 'Not started yet.' })));
  app.put('/api/my/:term', who, mine, wrap(async (req, res) => {
    if (!req.row) return res.status(404).json({ error: 'Not started yet.' });
    if (req.row.data.submitted) return res.status(409).json(LOCKED);
    await store.save(req.row, await cleanFor(req.form, req.body, req.row)); await store.dropUnusedFiles(req.row.id);
    res.json({ ok: true });
  }));
  app.post('/api/my/:term/upload', who, mine, upload.single('file'), wrap(async (req, res) => {
    if (!req.row) return res.status(404).json({ error: 'Not started yet.' });
    if (req.row.data.submitted) return res.status(409).json(LOCKED);
    await storeUpload(req, res, req.row.id, req.form.ind);
  }));
  app.get('/api/my/:term/file/:stored', who, mine, wrap(async (req, res) => (req.row ? sendProof(res, req.row.id, req.params.stored) : res.status(404).end())));
  // Edit again: a form whose owner may take it back after submitting (the HoD's) becomes editable with everything saved, until it is
  // finalised; the reviewers' marks stay, and it is reviewed again once submitted. Other forms are reopened by the Super Admin.
  app.post('/api/my/:term/reopen', who, mine, wrap(async (req, res) => {
    if (!req.row) return res.status(404).json({ error: 'Not started yet.' });
    if (!req.form.reopen) return res.status(403).json({ error: 'Ask the Super Admin to reopen this form.' });
    if (!req.row.data.submitted) return res.status(409).json({ error: 'This form is not submitted: you can still edit it.' });
    if (req.row.status === 'finalised') return res.status(409).json({ error: 'It has been finalised by the reviewer. Ask the Super Admin to reopen it.' });
    const { submitted, ...data } = req.row.data;
    await store.save(req.row, data); await store.audit(req.user.username, 'edit again', req.row.id, `${C.ROLES[req.form.kind]} took the submitted form back to edit`);
    res.json({ ok: true });
  }));
  app.post('/api/my/:term/submit', who, mine, wrap(async (req, res) => {
    if (!req.row) return res.status(404).json({ error: 'Not started yet.' });
    if (req.row.data.submitted) return res.status(409).json(LOCKED);
    const missing = C.problemsFor(req.form, req.row.data);
    if (missing.length) return res.status(409).json({ error: 'Everything marked * is compulsory. Still to fill: ' + missing.slice(0, 5).map(m => m.text).join('; ') + (missing.length > 5 ? ' …and ' + (missing.length - 5) + ' more' : ''), missing: missing.map(m => m.text) });
    req.row.data.submitted = { at: new Date().toISOString() };
    await store.save(req.row, req.row.data); await store.audit(req.user.username, 'submitted', req.row.id, `${C.ROLES[req.form.kind]} ${req.term || C.YEAR}`);
    res.json({ ok: true, at: req.row.data.submitted.at });
  }));

  // ================= review
  // what each reviewer's lists contain (opening one still needs can(view): drafts stay closed)
  const LIST = { hod: ['staff'], vp: ['staff', 'hod', 'po', 'pc', 'librarian', 'pd'], principal: ['staff', 'hod', 'vp', 'po', 'pc', 'librarian', 'pd'], secretary: C.KINDS, admin: C.KINDS };
  // the reviewer's notes of a form: verification checks (Yes / No + comment), review controls and approval items (text)
  // (a 2026-27 staff form: its checks, then the HoD's confirmation of the faculty's answers to the mandatory items, 'gate:<key>')
  const notesFor = (kind, data = {}) => (kind === 'staff' ? (data.tpl ? [...C.CHECKS_NEW.map((c, i) => ({ key: 'check:' + (i + 1), label: c, yesno: true })),
      ...C.GATES.filter(g => !g.auto).map(g => ({ key: 'gate:' + g.key, label: 'Mandatory item confirmed: ' + g.label, yesno: true, gate: g.key }))]
    : C.CHECKS.map((c, i) => ({ key: 'check:' + (i + 1), label: c, yesno: true })))
    : FORMS[kind].checks ? FORMS[kind].checks.map((c, i) => ({ key: 'check:' + (i + 1), label: c, yesno: true }))
    : [...FORMS[kind].controls.map((c, i) => ({ key: 'control:' + (i + 1), label: c })), ...FORMS[kind].approval.map(([k, l]) => ({ key: 'approval:' + k, label: l, approval: true }))]);
  async function review(row, u) {
    const form = formOf(row.kind, row.data), levels = await store.levels(row.id), notes = await store.notesMap(row.id), full = { ...row.data, ...levels };
    const per = C.periodOf(row.year, row.term), staffNew = row.kind === 'staff' && !!row.tpl;
    let annual = null;   // 2026-27 staff: the yearly figure = the average of the submitted semesters
    if (staffNew) { const t = (await store.finalsOf(row.year))[row.owner.toUpperCase()] || {}, v = Object.values(t); annual = { ...t, avg: v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length * 10) / 10 : null }; }
    return { id: row.id, kind: row.kind, kindName: row.kind === 'staff' ? 'Staff' : C.ROLES[row.kind], owner: row.owner, name: row.name, dept: row.dept, designation: row.designation,
      term: row.term, year: row.year, period: per ? per.label : row.year, tpl: row.tpl || '', status: row.status,
      data: row.data, levels, notes, noteList: notesFor(row.kind, row.data), totals: C.totals(full, form.ind), deviation: C.deviation(full, form.ind),
      outcome: staffNew ? C.outcome(full, notes) : null, annual,
      level: Auth.levelOf(u.role), can: { edit: Auth.can(u, 'edit', row), proceed: Auth.can(u, 'proceed', row), finalise: Auth.can(u, 'finalise', row) } };
  }
  const target = wrap(async (req, res, next) => {
    const row = await store.byId(Number(req.params.aid) || 0);
    if (!row || row.removed || !Auth.can(req.user, 'view', row)) return res.status(404).json({ error: 'Appraisal not found, or not yours to see.' });
    req.row = row; next();
  });
  app.get('/api/review/list', who, wrap(async (req, res) => {
    const kinds = LIST[req.user.role]; if (!kinds) return res.status(403).json({ error: 'This login does not review appraisals.' });
    const per = periodOf(req.query.p), rows = await store.listOf(kinds, { dept: req.user.role === 'hod' ? req.user.dept : null, year: per.year, term: per.term });
    res.json(rows.map(r => ({ id: Number(r.id), kind: r.kind, owner: r.owner, name: r.name, designation: r.designation, dept: r.dept, term: r.term, status: r.status, outcome: r.outcome,
      self: r.self_total == null ? null : Number(r.self_total), final: r.final_total == null ? (r.self_total == null ? null : Number(r.self_total)) : Number(r.final_total), canOpen: Auth.can(req.user, 'view', r) })));
  }));
  // the report of one list as a PDF (?kind=staff&d=CSE): the same appraisals the reviewer's list shows; drafts only as "not submitted yet"
  const STATUS = { draft: 'Being filled', submitted: 'Submitted', proceeded: 'Proceeded by HoD', finalised: 'Finalised' };
  // the analytics dashboards (dashboard.js), from the staff appraisals this login may open: a HoD gets their own department only (whatever is
  // asked); the Vice Principal, Principal, Secretary and Super Admin get any department (?d=CSE) or the whole college, with the leaders' own appraisals
  const DASH_ROLES = ['hod', 'vp', 'principal', 'secretary', 'admin'];
  async function dashboardOf(u, d, per) {
    const dept = u.role === 'hod' ? u.dept : C.DEPARTMENTS.includes(d) ? d : '', nw = C.isNewYear(per.year);
    const items = [];
    for (const r of await store.all('staff', { year: per.year, term: per.term })) if ((!dept || r.dept === dept) && r.status !== 'draft' && !r.removed && Auth.can(u, 'view', r))   // submitted ones only (the Super Admin can open drafts too)
      items.push({ code: r.owner, name: r.name, designation: (r.data.p1 || {}).designation || '', dept: r.dept, data: r.data, outcome: r.outcome, levels: await store.levels(r.id) });
    if (dept) return { scope: 'dept', dept, period: per.label, ...Dash.department(items, nw) };
    const kinds = LIST[u.role].filter(k => k !== 'staff'), rows = await store.listOf(kinds, { year: per.year }), leaders = [];
    for (const a of (await store.listAccounts()).filter(a => a.active && kinds.includes(a.role)).sort((x, y) => C.KINDS.indexOf(x.role) - C.KINDS.indexOf(y.role))) {
      const mine = rows.filter(r => r.kind === a.role && String(r.owner).toLowerCase() === a.username.toLowerCase());
      for (const r of mine.length ? mine : [null]) { const open = !!r && r.status !== 'draft' && Auth.can(u, 'view', r);
        leaders.push({ role: C.ROLES[a.role], name: a.name, username: a.username, dept: a.dept || '', term: r ? r.term : '', status: r ? r.status : 'not started',
          self: open ? Number(r.self_total) : null, final: open ? Number(r.final_total ?? r.self_total) : null }); }
    }
    return { scope: 'college', period: per.label, ...Dash.college(items, leaders, nw) };
  }
  app.get('/api/dashboard', who, wrap(async (req, res) => {
    if (!DASH_ROLES.includes(req.user.role)) return res.status(403).json({ error: 'This login has no dashboard.' });
    res.json(await dashboardOf(req.user, req.query.d, periodOf(req.query.p)));
  }));
  // the same dashboard as a PDF on A4 (dashpdf.js): as many pages as it needs, no chart cut between pages
  app.get('/api/dashboard.pdf', who, wrap(async (req, res) => {
    const u = req.user; if (!DASH_ROLES.includes(u.role)) return res.status(403).json({ error: 'This login has no dashboard.' });
    const per = periodOf(req.query.p), D = await dashboardOf(u, req.query.d, per), what = D.scope === 'dept' ? D.dept : 'Whole college';
    const pdf = await buildDashboard(D, { year: per.label, title: 'Analytics Dashboard – ' + what,
      subtitle: `${per.label}  ·  generated ${C.when(new Date().toISOString())} by ${u.name} (${C.ROLES[u.role]})  ·  final marks (after review)` });
    res.type('pdf').set('Content-Disposition', `attachment; filename="Appraisal-Dashboard-${what.replace(/[^A-Za-z0-9]+/g, '-')}-${per.id}.pdf"`).send(pdf);
  }));
  // the report of one list as a PDF (?kind=staff&d=CSE&sort=final-desc): the same appraisals the reviewer's list shows; drafts only as "not submitted yet"
  app.get('/api/review/report.pdf', who, wrap(async (req, res) => {
    const u = req.user, kind = String(req.query.kind || ''), dept = str(req.query.d, 10);
    if (!(LIST[u.role] || []).includes(kind)) return res.status(403).json({ error: 'This report is not available to your login.' });
    const per = periodOf(req.query.p), nw = kind === 'staff' && C.isNewYear(per.year), finals = nw ? await store.finalsOf(per.year) : {}, list = [];
    for (const r of (await store.listOf([kind], { dept: u.role === 'hod' ? u.dept : null, year: per.year, term: per.term })).filter(r => !dept || r.dept === dept)) {
      const open = r.status !== 'draft' && Auth.can(u, 'view', r), rv = open ? await review(await store.byId(r.id), u) : null, t = rv && rv.totals;
      const sw = t ? C.strengths(t.rows, formOf(kind, rv.data).ind) : { weak: [], strong: [] }, a = Object.values(finals[r.owner.toUpperCase()] || {});
      list.push({ code: r.owner, name: r.name || '-', designation: r.designation, status: C.reportStatus(kind, r.status, STATUS), self: t && t.self, final: t && t.final, weak: sw.weak, strong: sw.strong,
        outcome: rv && rv.outcome ? rv.outcome.band : '', annual: open && a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length * 10) / 10 : null });
    }
    const rows = C.sortReport(list, req.query.sort), done = rows.filter(x => x.self != null), avg = f => (done.length ? String(Math.round(done.reduce((s, x) => s + f(x), 0) / done.length * 10) / 10) : '-');
    const what = (kind === 'staff' ? 'Staff' : C.ROLES[kind]) + (dept || u.dept ? ' – ' + (dept || u.dept) : '');
    const pdf = await buildReport({ year: per.label, title: 'Appraisal Report – ' + what, by: `${u.name} (${C.ROLES[u.role]})`, newYear: nw,
      subtitle: `${per.label}  ·  generated ${C.when(new Date().toISOString())} by ${u.name} (${C.ROLES[u.role]})${C.REPORT_SORTS[req.query.sort] && req.query.sort !== 'list' ? '  ·  sorted by ' + C.REPORT_SORTS[req.query.sort].toLowerCase() : ''}`,
      summary: [['Total Faculty Members', String(rows.length)], ['Submitted Faculty records', String(done.length)],
        ['Average Self Assessment Score', avg(x => x.self)], ['Average Final Assessment Score', avg(x => x.final)]],
      note: 'Self = the marks calculated from the entries; Final = after the review (HoD, Vice Principal, Principal, Secretary); Change = Final - Self. Weaker / stronger section = the section(s) with the lowest / highest share of their maximum marks in the final marks.'
        + (nw ? ' Outcome: below 60 Falls short, 60 - 79 Meets, 80 and above Exceeds (with half of the Category II marks); a mandatory item missed = Falls short. Year = the average of the semesters submitted.' : ''),
      rows });
    res.type('pdf').set('Content-Disposition', `attachment; filename="Appraisal-Report-${what.replace(/[^A-Za-z0-9]+/g, '-')}-${per.id}.pdf"`).send(pdf);
  }));
  app.get('/api/review/:aid', who, target, wrap(async (req, res) => res.json(await review(req.row, req.user))));
  app.get('/api/review/:aid/file/:stored', who, target, wrap(async (req, res) => sendProof(res, req.row.id, req.params.stored)));
  // the reviewer's marks (0 … max of the section, two decimals: half of a 2026-27 item can be 1.25; empty = no change at this level), remarks (why), overall remark and notes
  app.put('/api/review/:aid', who, target, wrap(async (req, res) => {
    const u = req.user, row = req.row, lv = Auth.levelOf(u.role), form = formOf(row.kind, row.data), b = req.body || {};
    if (!lv || !Auth.can(u, 'edit', row)) return res.status(403).json({ error: 'You can view this appraisal but not change it now.' });
    const prev = await review(row, u), before = prev.levels[lv] || { ind: {}, overall: null }, log = [];
    for (const ind of form.ind) {
      const x = (b.marks || {})[ind.code]; if (!x) continue;
      const raw = String(x.marks ?? '').trim(), m = raw === '' ? null : Math.round(parseFloat(raw) * 100) / 100, remark = str(x.remark, 1000);
      if (m !== null && (!isFinite(m) || m < 0 || m > ind.max)) return res.status(400).json({ error: `${ind.code}: marks must be between 0 and ${ind.max}.` });
      const old = before.ind[ind.code] || { marks: null, remark: '' };
      if (old.marks === m && old.remark === remark) continue;
      if (m === null && !remark) await store.clearMark(row.id, lv, ind.code); else await store.setMark(row.id, lv, ind.code, m, remark || null, u.username);
      log.push(`${ind.code}: ${old.marks ?? prev.totals.rows[ind.code].final} -> ${m ?? '-'}${remark !== old.remark ? ' (remark: ' + (remark || 'removed') + ')' : ''}`);
    }
    if (b.overall !== undefined) {
      const o = str(b.overall, 2000), old = (before.overall || {}).remark || '';
      if (o !== old) { if (o) await store.setMark(row.id, lv, 'overall', null, o, u.username); else await store.clearMark(row.id, lv, 'overall'); log.push('overall remark ' + (o ? 'saved' : 'removed')); }
    }
    for (const n of notesFor(row.kind, row.data)) {
      const x = (b.notes || {})[n.key]; if (!x) continue;
      const answer = n.yesno && (x.answer === 'Yes' || x.answer === 'No') ? x.answer : null, text = str(x.text, 2000);
      await store.setNote(row.id, n.key, answer, text || null, u.username);
    }
    await store.refresh(row.id);   // the final total and the outcome
    const now = await review(row, u);
    if (log.length) await store.audit(u.username, `marks (${C.ROLES[lv]})`, row.id, log.join('; '));
    res.json(now);
  }));
  for (const [act, status, label] of [['proceed', 'proceeded', 'Proceeded to the Vice Principal / Principal'], ['finalise', 'finalised', 'Finalised']]) {
    app.post(`/api/review/:aid/${act}`, who, target, wrap(async (req, res) => {
      if (!Auth.can(req.user, act, req.row)) return res.status(403).json({ error: `You cannot ${act} this appraisal now.` });
      await store.setStatus(req.row.id, status, req.user.username); await store.audit(req.user.username, act, req.row.id, label);
      res.json(await review(await store.byId(req.row.id), req.user));
    }));
  }
  app.get('/api/review/:aid/log', who, target, wrap(async (req, res) => res.json(await store.auditOf(req.row.id))));
  // the Super Admin reopens a submitted form of a HoD, Vice Principal, Principal or officer so that its owner can correct it (the review marks
  // stay; it is reviewed again once submitted). Staff forms belong to the staff site and are reopened there.
  app.post('/api/review/:aid/reopen', who, target, wrap(async (req, res) => {
    const row = req.row;
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'Only the Super Admin can reopen a form.' });
    if (row.kind === 'staff') return res.status(400).json({ error: 'Staff forms are reopened on the staff site (node unlock.js <faculty code> there).' });
    if (row.status === 'draft') return res.status(409).json({ error: 'This form is not submitted.' });
    const { submitted, ...data } = row.data;
    await store.save(row, data); await store.audit(req.user.username, 'reopen', row.id, 'Reopened for the owner to correct');
    res.json(await review(await store.byId(row.id), req.user));
  }));

  // the Super Admin deletes an appraisal (a duplicate, a test entry): it is gone from every list, report and dashboard of every login.
  // A staff appraisal is only marked deleted (it can be restored); any other appraisal is taken out of the database with its entries, files,
  // marks and notes, and its owner can start a new one.
  app.post('/api/review/:aid/delete', who, target, wrap(async (req, res) => {
    const row = req.row, u = req.user, what = `${row.kind === 'staff' ? 'Staff' : C.ROLES[row.kind]} ${row.owner}${row.name ? ' (' + row.name + ')' : ''}`;
    if (u.role !== 'admin') return res.status(403).json({ error: 'Only the Super Admin can delete an appraisal.' });
    if (row.kind === 'staff') await store.setRemoved(row.id, u.username);
    else await store.drop(row.id);   // with its entries, files, marks and notes
    await store.audit(u.username, 'deleted', row.id, what);
    res.json({ ok: true });
  }));
  const onlyAdmin = (req, res, next) => (req.user.role === 'admin' ? next() : res.status(403).json({ error: 'Only the Super Admin can do this.' }));
  app.get('/api/admin/deleted', who, onlyAdmin, wrap(async (req, res) => res.json(await store.removedList())));
  app.post('/api/admin/deleted/:aid/restore', who, onlyAdmin, wrap(async (req, res) => {
    const row = await store.byId(Number(req.params.aid) || 0); if (!row || !row.removed) return res.status(404).json({ error: 'No such deleted appraisal.' });
    await store.setRemoved(row.id, null); await store.audit(req.user.username, 'restored', row.id, `Staff ${row.owner}`);
    res.json({ ok: true });
  }));

  // ================= logins, managed by the Super Admin on the site (the same rules as accounts.js)
  const admin = (req, res, next) => (req.user.role === 'admin' ? next() : res.status(403).json({ error: 'Only the Super Admin manages the logins.' }));
  const USER_RE = /^[A-Za-z0-9._-]{3,40}$/, pwOk = p => typeof p === 'string' && p.length >= 8 && p.length <= 100;
  const PW_RULE = 'The one-time password must have 8 to 100 characters.';
  app.get('/api/admin/logins', who, admin, wrap(async (req, res) => res.json((await store.listAccounts()).map(a => ({ username: a.username, name: a.name, role: a.role,
    roleName: C.ROLES[a.role], dept: a.dept || '', active: !!a.active, oneTime: !!a.must_change })))));
  // a new login with a one-time password: its owner chooses their own at the first login
  app.post('/api/admin/logins', who, admin, wrap(async (req, res) => {
    const b = req.body || {}, role = String(b.role || ''), dept = role === 'hod' ? C.deptOf(b.dept) : null, username = str(b.username, 40), name = str(b.name, 100);
    if (!C.ROLES[role]) return res.status(400).json({ error: 'Choose the role.' });
    if (role === 'hod' && !dept) return res.status(400).json({ error: 'Choose the department of the HoD.' });
    if (!USER_RE.test(username)) return res.status(400).json({ error: 'The username must have 3 to 40 letters, numbers, dots, dashes or underscores.' });
    if (!name) return res.status(400).json({ error: 'Type the full name.' });
    if (!pwOk(b.password)) return res.status(400).json({ error: PW_RULE });
    if (await store.findAccount(username)) return res.status(409).json({ error: `The username "${username}" already exists.` });
    const other = role === 'hod' && await store.activeHod(dept);
    if (other) return res.status(409).json({ error: `${dept} already has an active HoD login (${other.username}). Disable it first.` });
    await store.addAccount({ username, name, role, dept, passwordHash: await Auth.hash(b.password) });
    await store.audit(req.user.username, 'account added', null, `${username}: ${C.ROLES[role]}${dept ? ' ' + dept : ''}`);
    res.json({ ok: true });
  }));
  // a forgotten password: a new one-time password (and the lock after wrong passwords is lifted)
  app.post('/api/admin/logins/:username/password', who, admin, wrap(async (req, res) => {
    const a = await store.findAccount(req.params.username); if (!a) return res.status(404).json({ error: 'No such login.' });
    if (!pwOk((req.body || {}).password)) return res.status(400).json({ error: PW_RULE });
    await store.setPassword(a.username, await Auth.hash(req.body.password), true); Auth.forgive(a.username);
    await store.audit(req.user.username, 'account reset', null, a.username);
    res.json({ ok: true });
  }));
  app.post('/api/admin/logins/:username/active', who, admin, wrap(async (req, res) => {
    const a = await store.findAccount(req.params.username), on = (req.body || {}).active === true; if (!a) return res.status(404).json({ error: 'No such login.' });
    if (!on && a.username.toLowerCase() === req.user.username.toLowerCase()) return res.status(400).json({ error: 'You cannot disable your own login.' });
    const other = on && a.role === 'hod' && await store.activeHod(a.dept);
    if (other && other.username !== a.username) return res.status(409).json({ error: `${a.dept} already has an active HoD login (${other.username}). Disable it first.` });
    await store.setActive(a.username, on); await store.audit(req.user.username, on ? 'account enabled' : 'account disabled', null, a.username);
    res.json({ ok: true });
  }));
};
