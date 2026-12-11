// Section text copied from the appraisal form (with the changes requested in changes-appraisal.txt).
// Shared by server (validation, PDF) and browser. To change the template: edit this file only.
// Each section = groups of rows (typed fields) + an automatic scoring rule. Nobody types marks.
(function (root) {
  const YEAR = '2025-26', YEAR_LABEL = '2025–26', YEAR_FULL = '2025 to 2026';   // the year of the leaders' own forms; the staff periods are in PERIODS below
  const B5 = [[5, 5], [4, 4], [3, 3], [2, 2], [1, 1], [0, 0]], B4 = [[4, 4], [3, 3], [2, 2], [1, 1], [0, 0]], B3 = [[3, 3], [2, 2], [1, 1], [0, 0]];
  const DEFAULT_MB = 5;   // largest proof file per section; a section can set its own `maxMB`
  const DEPARTMENTS = ['CSE', 'AI&DS', 'IT', 'EEE', 'ECE', 'MECH', 'CIVIL', 'S&H'];
  const deptOf = v => DEPARTMENTS.find(d => d.toLowerCase() === String(v || '').trim().toLowerCase()) || '';   // '' = not a valid department
  const O = (...l) => l.map(x => ({ l: x }));            // plain dropdown options
  const SEM = O('Odd', 'Even');

  const IND = [
    { code: 'A1', domain: 'A', title: 'University results', max: 20,
      count: 'Average pass % in all theory and theory cum practical courses you handled, using the latest declared Anna University result (if this semester’s result is not out, use the previous semester’s).',
      proof: 'University result, course-wise pass statement',
      rule: '90% and above = 20 | 85 – 89% = 15 | 80 – 84% = 14 | 70 – 79% = 12 | 60 – 69% = 10 | 55 – 59% = 8 | Below 55% = 0',
      groups: [{ id: 'r', fields: [
        { k: 'subject', label: 'Subject (code – name)' },
        { k: 'session', label: 'Result session', type: 'select', options: O('NOV/DEC', 'APR/MAY') },
        { k: 'pct', label: 'Pass %', type: 'number', min: 0, max: 100, suffix: '%' }] }],
      // the average of ALL subjects (rounded to the whole number, as the form says) decides the marks
      scoring: { kind: 'avg', field: 'pct', bands: [[90, 20], [85, 15], [80, 14], [70, 12], [60, 10], [55, 8], [0, 0]] } },

    { code: 'A2', domain: 'A', title: 'Proactive initiatives', max: 10,
      count: 'Extra academic activities for your students completed with student list and result (remedial / bridge class, peer learning, value-added course, slow / advanced learner support). Routine classes do not count.',
      proof: 'Activity report with student list and result',
      rule: '4 or more = 10 | 3 = 8 | 2 = 6 | 1 = 3 | None = 0',
      gate: { label: 'Any proactive initiatives?' },
      groups: [{ id: 'r', fields: [
        { k: 'activity', label: 'Activity name' },
        { k: 'subject', label: 'Name of subject – Sem / Dept' },
        { k: 'students', label: 'No. of students', type: 'number', min: 1, suffix: ' students' }] }],
      scoring: { kind: 'count', bands: [[4, 10], [3, 8], [2, 6], [1, 3], [0, 0]] } },

    { code: 'B1', domain: 'B', title: 'Publications and patents / Research guidance', max: 20, maxMB: 10,   // journal papers, books, patent documents
      count: 'Publications and patents: Add points. Scopus / WoS journal by quartile: Q1 = 5, Q2 = 4, Q3 = 3, Q4 = 2. Scopus / WoS conference paper or book chapter = 2. Book with ISBN by a reputed publisher = 2. UGC-CARE journal = 1. Patent granted = 3; patent published or design registered = 1. Quartile: best quartile in SJR (Scopus) or JCR (WoS) for the publication year. NSCET affiliation required; discontinued or predatory journals = 0.\nResearch guidance (Papers considered strictly, papers published along with UG/PG students considered): Add points: PhD awarded = 4; PhD scholar registered under you = 2 each; Papers considered strictly, papers published along with UG/PG students considered = 1.',
      proof: 'First page, DOI, SJR / JCR quartile proof, patent / ISBN proof; supervisor approval, scholar / project list with output',
      rule: 'Publications and patents: 6 or more points = 15 | 4 – 5 points = 13 | 3 points = 11 | 2 points = 9 | 1 point = 6 | 0 points = 0\nResearch guidance: 5 or more points = 5 | 4 points = 4 | 3 points = 3 | 2 points = 2 | 1 point = 1 | 0 points = 0\nThe marks of both parts are added (maximum 20).',
      summary: ['Publications & Patents (15 marks): Points are awarded for Scopus/WoS journal publications by quartile, conference papers, books, and patents, with marks based on total points. NSCET affiliation and valid publication/patent evidence are mandatory.',
                'Research Guidance (5 marks): PhD awarded – 4 points; registered PhD scholar – 2 points each; eligible papers published with UG/PG students – 1 point each.',
                'Maximum: 20 marks. Submit first-page/DOI, SJR/JCR quartile, patent/ISBN proofs, supervisor approval, and scholar/project output lists.'],
      groups: [
        { id: 'pub', label: 'Publications and patents', fields: [
          { k: 'title', label: 'Title of the Paper' },
          { k: 'journal', label: 'Journal name' },
          { k: 'type', label: 'Type', type: 'select', options: [
            { l: 'Scopus / WoS journal – Q1 (5 points)', p: 5 }, { l: 'Scopus / WoS journal – Q2 (4 points)', p: 4 }, { l: 'Scopus / WoS journal – Q3 (3 points)', p: 3 }, { l: 'Scopus / WoS journal – Q4 (2 points)', p: 2 },
            { l: 'Scopus / WoS conference paper or book chapter (2 points)', p: 2 }, { l: 'Book with ISBN by a reputed publisher (2 points)', p: 2 }, { l: 'UGC-CARE journal (1 point)', p: 1 },
            { l: 'Patent granted (3 points)', p: 3 }, { l: 'Patent published or design registered (1 point)', p: 1 }] }] },
        { id: 'guide', tag: 'Research guidance', label: 'Research guidance (Papers considered strictly, papers published along with UG/PG students considered)', fields: [
          { k: 'type', label: 'Type', type: 'select', options: [
            { l: 'PhD awarded (4 points)', p: 4 }, { l: 'PhD scholar registered under you (2 points)', p: 2 },
            { l: 'Papers considered strictly, papers published along with UG/PG students considered (1 point)', p: 1, cap: 4 }] },   // the 1-point items count up to 4 marks only
          { k: 'name', label: 'Name of PhD scholar / UG/PG student and paper title' },
          { k: 'sem', label: 'Sem', type: 'select', options: SEM }] }],
      scoring: { kind: 'parts', parts: [
        { group: 'pub', kind: 'points', field: 'type', bands: [[6, 15], [4, 13], [3, 11], [2, 9], [1, 6], [0, 0]] },
        { group: 'guide', kind: 'points', field: 'type', bands: B5 }] } },

    { code: 'C1', domain: 'C', title: 'FDP / STTP', max: 5,
      count: 'Total days of FDP / STTP / workshop attended (AICTE ATAL, NITTTR, university, or other institutions; online or offline; full-day sessions only). AICTE-NPTEL FDPs are claimed in C2.',
      proof: 'Certificates',
      rule: '5 days or more = 5 | 4 days = 4 | 3 days = 3 | 2 days = 2 | 1 day = 1 | None = 0',
      groups: [{ id: 'r', fields: [
        { k: 'name', label: 'Name' }, { k: 'course', label: 'Course name' },
        { k: 'duration', label: 'Duration (days)', type: 'number', min: 0, suffix: ' day(s)' },
        { k: 'date', label: 'Date (from – to)', type: 'period' }] }],
      scoring: { kind: 'sum', field: 'duration', bands: B5 } },

    { code: 'C2', domain: 'C', title: 'NPTEL / SWAYAM / Online Academic Certifications/Technical certifications', max: 8,
      count: 'NPTEL / SWAYAM / Online Academic Certifications: Add points for online academic courses completed this semester, related to your field (at least 4 weeks): NPTEL, SWAYAM, or a course by a university / IIT / NIT / IIIT on Coursera, edX or similar. Course with a proctored exam = 2 each; course without a proctored exam = 1 each. The score obtained is not considered.\nTechnical certification: Best industry certification earned this semester. Proctored vendor exam (AWS, Microsoft, Google, Cisco, Oracle, NVIDIA, Red Hat, etc.): Professional / Expert, Associate, or Fundamentals level.',
      proof: 'Completion certificate; credential ID / verification link',
      rule: 'NPTEL / SWAYAM / Online Academic Certifications: 5 or more points = 5 | 4 points = 4 | 3 points = 3 | 2 points = 2 | 1 point = 1 | 0 points = 0\nTechnical certification: Professional / Expert = 5 | Associate = 4 | Fundamentals = 3 | Vendor skill badge with assessment = 2 | Attendance only = 1 | None = 0\nThe marks of both parts are added (maximum 8).',
      summary: ['NPTEL / SWAYAM / Online Academic Certifications (up to 5 marks): Points are awarded for online academic courses completed this semester, related to your field (at least 4 weeks) – NPTEL, SWAYAM, or a university / IIT / NIT / IIIT course on Coursera, edX or similar. Proctored exam – 2 points each; non-proctored – 1 point each. The score obtained is not considered.',
                'Technical certification (up to 5 marks): Best industry certification earned this semester through a proctored vendor exam (AWS, Microsoft, Google, Cisco, Oracle, NVIDIA, Red Hat, etc.) – Professional / Expert 5, Associate 4, Fundamentals 3, vendor skill badge with assessment 2, attendance only 1.',
                'Maximum: 8 marks (both parts added). Submit the completion certificate and the credential ID / verification link.'],
      note: [['Proctored', 'You wrote the certification exam under supervision (at an authorised exam centre, or with live / online invigilation, as in the NPTEL / SWAYAM proctored certification exam), and the certificate carries the exam result. Counts 2 points.'],
             ['Non-proctored', 'You only completed the course (videos, assignments or unsupervised online quizzes) and received a completion certificate without a supervised exam, as with most Coursera / edX course certificates. Counts 1 point.']],
      groups: [
        { id: 'online', tag: 'NPTEL / SWAYAM / online course', label: 'NPTEL / SWAYAM / Online Academic Certifications', fields: [
          { k: 'name', label: 'Name' }, { k: 'course', label: 'Course name' }, { k: 'duration', label: 'Duration' },
          { k: 'date', label: 'Date (from – to)', type: 'period' },
          { k: 'type', label: 'Proctored or non-proctored?', type: 'select', options: [{ l: 'Proctored (2 points)', p: 2 }, { l: 'Non-proctored (1 point)', p: 1 }] }] },
        { id: 'tech', label: 'Technical certification', fields: [
          { k: 'name', label: 'Name' }, { k: 'course', label: 'Course name' }, { k: 'duration', label: 'Duration' },
          { k: 'date', label: 'Date (from – to)', type: 'period' },
          { k: 'type', label: 'Level', type: 'select', options: [
            { l: 'Professional / Expert (5)', p: 5 }, { l: 'Associate (4)', p: 4 }, { l: 'Fundamentals (3)', p: 3 }, { l: 'Vendor skill badge with assessment (2)', p: 2 }, { l: 'Attendance only (1)', p: 1 }] }] }],
      scoring: { kind: 'parts', parts: [
        { group: 'online', kind: 'points', field: 'type', bands: B5 },
        { group: 'tech', kind: 'best', field: 'type' }] } },

    { code: 'D1', domain: 'D', title: 'Funded projects and consultancy', max: 10,
      count: 'Best status reached this semester for funded work.',
      proof: 'Sanction order, fund receipt, submission proof',
      rule: 'PI of a sanctioned external project = 10 | Co-PI of a sanctioned external project = 8 | Consultancy or industry-sponsored work completed = 7 | Funded student project as guide (TNSCST, IEDC, etc.) = 5 | Internal college projects (TMHNU-NSCET) = 5 | Proposal submitted to a funding agency = 3 | None = 0',
      pick: { label: 'Best status', options: [
        { l: 'PI of a sanctioned external project', p: 10 }, { l: 'Co-PI of a sanctioned external project', p: 8 }, { l: 'Consultancy or industry-sponsored work completed', p: 7 },
        { l: 'Funded student project as guide (TNSCST, IEDC, etc.)', p: 5 }, { l: 'Internal college projects (TMHNU-NSCET)', p: 5 }, { l: 'Proposal submitted to a funding agency', p: 3 }] },
      groups: [{ id: 'r', proofOnly: true, fields: [] }],
      scoring: { kind: 'pick' } },

    { code: 'D2', domain: 'D', title: 'Industry projects and collaboration', max: 10,
      count: 'Add points: student project done for / sponsored by industry (completed) = 2; project pitched to industry with written response = 1; MoU activity = 2; internship batch arranged = 2; industry visit or industry expert talk organised = 1.',
      proof: 'Industry letter / email, report, MoU, attendance',
      rule: '8 or more points = 10 | 6 – 7 points = 8 | 4 – 5 points = 6 | 3 points = 4 | 1 – 2 points = 2 | 0 points = 0',
      groups: [{ id: 'r', fields: [
        { k: 'project', label: 'Name of project' }, { k: 'industry', label: 'Name of industry' },
        { k: 'period', label: 'Period of collaboration (from – to)', type: 'period' },
        { k: 'type', label: 'Type', type: 'select', options: [
          { l: 'Student project done for / sponsored by industry – completed (2 points)', p: 2 }, { l: 'Project pitched to industry with written response (1 point)', p: 1 },
          { l: 'MoU activity (2 points)', p: 2 }, { l: 'Internship batch arranged (2 points)', p: 2 }, { l: 'Industry visit or industry expert talk organised (1 point)', p: 1 }] }] }],
      scoring: { kind: 'points', field: 'type', bands: [[8, 10], [6, 8], [4, 6], [3, 4], [1, 2], [0, 0]] } },

    { code: 'E1', domain: 'E', title: 'Admission', max: 5,
      count: 'Add points: admission through your verified referral = 2; school visit or counselling camp = 1. The same admission cannot be claimed by two faculty.',
      proof: 'Admission office certificate, visit report',
      rule: '5 or more points = 5 | 4 points = 4 | 3 points = 3 | 2 points = 2 | 1 point = 1 | 0 points = 0',
      groups: [{ id: 'r', pts: 2, fields: [   // 2 points for every admission through the staff member's referral
        { k: 'student', label: 'Name of student' }, { k: 'dept', label: 'Dept' }, { k: 'reg', label: 'Reg no' }, { k: 'centre', label: 'Admission centre' }] }],
      scoring: { kind: 'points', bands: B5 } },

    { code: 'E2', domain: 'E', title: 'Placement', max: 4,
      count: 'Add points: student placed through you = 2; placement drive or placement training programme coordinated = 2; company lead converted into a drive = 1. Internships are claimed in D2.',
      proof: 'Placement office certificate',
      rule: '4 or more points = 4 | 3 points = 3 | 2 points = 2 | 1 point = 1 | 0 points = 0',
      groups: [
        { id: 'placed', label: 'Student placed through you', pts: 2, fields: [{ k: 'student', label: 'Name of student' }] },
        { id: 'drive', label: 'Placement drive or placement training programme coordinated', pts: 2, fields: [{ k: 'name', label: 'Placement drive / training programme' }, { k: 'date', label: 'Date (from – to)', type: 'period' }] },
        { id: 'lead', label: 'Company lead converted into a drive', pts: 1, fields: [{ k: 'company', label: 'Name of company' }] }],
      scoring: { kind: 'points', bands: B4 } },

    { code: 'E3', domain: 'E', title: 'Cell and college activities', max: 3,
      count: 'Add points: coordinator of a cell / committee with completed work (IQAC, IIC, R&D, EDC, NBA / NAAC, NSS, club, exam cell) = 2; support role in a cell, department or college event = 1.',
      proof: 'Office order, minutes, event report',
      rule: '3 or more points = 3 | 2 points = 2 | 1 point = 1 | 0 points = 0',
      groups: [{ id: 'r', fields: [
        { k: 'type', label: 'Activity', type: 'select', options: [{ l: 'Cell activity – coordinator (2 points)', p: 2 }, { l: 'College activity – support role (1 point)', p: 1 }] },
        { k: 'date', label: 'Date (from – to)', type: 'period' }] }],
      scoring: { kind: 'points', field: 'type', bands: B3 } },

    { code: 'E4', domain: 'E', title: 'Resource person, programmes and recognition', max: 5,
      count: 'Add points: resource person / invited talk / session chair outside NSCET = 2; programme organised as convenor (FDP, workshop, seminar, symposium, hackathon, conference) = 2, as co-coordinator = 1; question paper setter, external examiner, or journal / conference reviewer = 1; award from an external body = 2.',
      proof: 'Invitation / appointment letter, brochure, report, award certificate',
      rule: '5 or more points = 5 | 4 points = 4 | 3 points = 3 | 2 points = 2 | 1 point = 1 | 0 points = 0',
      groups: [{ id: 'r', pts: 2, fields: [   // 2 points for every entry
        { k: 'topic', label: 'Name of topic' }, { k: 'org', label: 'Name of the college / organization' }, { k: 'date', label: 'Date (from – to)', type: 'period' }] }],
      scoring: { kind: 'points', bands: B5 } },
  ];

  const DOMAINS = {
    A: 'Academics, Results and Proactive Initiatives', B: 'Research, Publications and Guidance',
    C: 'Skills Upgradation and Certifications', D: 'Industry–Academia Collaboration', E: 'Contribution to College' };
  const CHECKS = [
    'Proof checked for every claim and proof numbers match the Proof index (Part VI)',
    'Result % and activity records checked (A1, A2)',
    'Papers and patents checked: index, quartile, DOI, NSCET affiliation (B1)',
    'Certificates and credential IDs checked (C1–C2)',
    'Project / collaboration proof checked (D1–D2)',
    'Admission / placement confirmed by the office; activity and programme proof checked (E1–E4)',
    'Reason written for every mark changed'];

  // ================= From 2026-27 (Self Appraisal.pptx): one form per semester, five categories, the items and marks depend on the designation.
  // Every item scores full / half / zero: done in the semester with proof = full, partly done = half, not done or no proof = 0.
  const CATEGORIES = { I: 'Academics & Results', II: 'Research & Guidance', III: 'Skills & Certifications', IV: 'Industry & Placement', V: 'Institutional Contribution & Leadership' };
  const DESIGNATIONS = { ap: 'Assistant Professor (non-PhD)', app: 'Assistant Professor with PhD', asp: 'Associate Professor', prof: 'Professor' };
  const h2 = x => Math.round(x * 100) / 100, half = max => h2(max / 2);
  const PERIOD_F = { k: 'date', label: 'Date (from – to)', type: 'period' };
  const DONE = max => [{ l: `Done (${max} marks)`, p: max }, { l: `Partly done (${half(max)} marks)`, p: half(max) }];
  // an item scored by the best status of its rows: what was done, when, and how far
  const status = (code, title, max, count, proof, opts = DONE(max), what = 'Details (title / event / where)', extra = {}) =>
    ({ code, domain: code.replace(/\d+$/, ''), title, max, count, proof, rule: opts.map(o => o.l).join(' | ') + ' | Not done or no proof = 0',
      groups: [{ id: 'r', fields: [{ k: 'details', label: what }, PERIOD_F, { k: 'status', label: 'Status', type: 'select', options: opts }] }], scoring: { kind: 'best', field: 'status' }, ...extra });
  // an item with a target: the total of a figure (hours, rupees, admissions) reaching the target = full, part of it = half
  const goal = (code, title, max, count, proof, fields, field, target, unit) =>
    ({ code, domain: code.replace(/\d+$/, ''), title, max, count, proof, rule: `${target} ${unit} or more = ${max} | less than ${target} ${unit} = ${half(max)} | none = 0`,
      groups: [{ id: 'r', fields }], scoring: { kind: 'goal', field, target } });
  const result = (code, max) => ({ code, domain: 'I', title: 'University result in subjects handled', max,
    count: 'Theory and theory cum lab courses you handled in this semester (odd / even semester of the academic year), with the latest Anna University result. Each course scores full, half or zero; the item gets the average of the courses.',
    proof: 'University result, course-wise pass statement with the Anna University average',
    rule: `Per course: pass % 90 or more, or at or above the Anna University average for the subject = full | 75 – 89% = half | below 75% and below the university average = 0. Marks = ${max} × the average of the courses.`,
    groups: [{ id: 'r', fields: [{ k: 'subject', label: 'Course (code – name)' }, { k: 'ctype', label: 'Course type', type: 'select', options: O('Theory', 'Theory cum lab') },
      { k: 'session', label: 'Result session', type: 'select', options: O('NOV/DEC', 'APR/MAY') }, { k: 'pct', label: 'Pass %', type: 'number', min: 0, max: 100, suffix: '%' },
      { k: 'uavg', label: 'Anna University average pass % for the subject', type: 'number', min: 0, max: 100, suffix: '%' }] }],
    scoring: { kind: 'result', field: 'pct', avg: 'uavg' } });
  const improve = (code, res, part, ach) => ({ code, domain: 'I', title: 'Student improvement and mentoring', max: res + part + ach,
    count: `Student's result: slow learners (below 50% in Internal 1) who gained 10 or more percentage points by the Model exam, with the remedial class record. External participation: your students in events outside NSCET. Achievement: prizes and awards your students won.`,
    proof: 'Internal 1 and Model exam marks with the remedial class record; participation and prize certificates',
    rule: `Student's result (${res}): 90% or more of the slow learners improved = ${res} | 75 – 89% = ${half(res)} | below 75% = 0\nExternal participation (${part}): at least one = ${part}\nAchievement (${ach}): at least one = ${ach}\nThe three parts are added.`,
    groups: [
      { id: 'res', label: "Student's result – slow learners", fields: [{ k: 'course', label: 'Course / class' }, { k: 'slow', label: 'Slow learners (below 50% in Internal 1)', type: 'number', min: 1 },
        { k: 'gained', label: 'Of them, gained 10 or more points by the Model exam', type: 'number', min: 0 }] },
      { id: 'part', label: 'External participation', fields: [{ k: 'event', label: 'Event and place' }, { k: 'students', label: 'No. of students', type: 'number', min: 1 }, PERIOD_F] },
      { id: 'ach', label: 'Achievement', fields: [{ k: 'student', label: 'Student(s)' }, { k: 'award', label: 'Prize / award and event' }, PERIOD_F] }],
    scoring: { kind: 'parts', parts: [{ group: 'res', kind: 'ratio', num: 'gained', den: 'slow', full: 90, half: 75, max: res },
      { group: 'part', kind: 'count', bands: [[1, part], [0, 0]] }, { group: 'ach', kind: 'count', bands: [[1, ach], [0, 0]] }] } });
  const feedback = code => ({ code, domain: 'I', title: "Students' feedback (average)", max: 5,
    count: 'The average feedback score of your courses this semester, on the 5-point scale, from the college feedback report.', proof: 'Feedback report',
    rule: 'Marks = the average feedback score (out of 5)', groups: [{ id: 'r', fields: [{ k: 'course', label: 'Course / class' }, { k: 'score', label: 'Average feedback (out of 5)', type: 'number', min: 0, max: 5, step: 0.01 }] }],
    scoring: { kind: 'scale', field: 'score', of: 5 } });
  const fdp = (code, max) => goal(code, 'FDP, STTP or ATAL programme (20 hours or more, under 5 days)', max, 'FDP / STTP / AICTE ATAL programmes attended this semester; the hours are added.',
    'Certificates', [{ k: 'name', label: 'Programme and organiser' }, { k: 'hours', label: 'Hours', type: 'number', min: 1, suffix: ' hours' }, PERIOD_F], 'hours', 20, 'hours');
  const nptel = (code, max) => status(code, 'NPTEL or professional certification', max, 'One NPTEL course or professional (vendor) certification a year.', 'Certificate; credential ID / verification link',
    [{ l: `Certificate earned (${max} marks)`, p: max }, { l: `Course done, exam / result awaited (${half(max)} marks)`, p: half(max) }], 'Course / certification and provider');
  const talk = (code, max) => status(code, 'Resource person or invited talk', max, 'Resource person, invited talk or session chair outside NSCET.', 'Invitation letter, brochure or certificate',
    [{ l: `Delivered (${max} marks)`, p: max }], 'Topic and college / organisation');
  const confP = code => status(code, 'Conference paper presented and published', 5, 'At least one conference paper this semester (NSCET affiliation).', 'Paper first page, proceedings / DOI, certificate',
    [{ l: 'Presented and published (5 marks)', p: 5 }, { l: 'Presented, publication awaited (2.5 marks)', p: 2.5 }], 'Paper title and conference', { maxMB: 10 });
  const journal5 = code => status(code, 'Journal paper (Scopus indexed)', 5, 'At least one Scopus-indexed journal paper (NSCET affiliation). Submitted but not yet accepted = half.', 'First page, acceptance / DOI, Scopus indexing proof',
    [{ l: 'Accepted or published (5 marks)', p: 5 }, { l: 'Submitted, not yet accepted (2.5 marks)', p: 2.5 }], 'Paper title and journal', { maxMB: 10 });
  const journalTarget = code => ({ code, domain: 'II', title: 'Journal paper (Scopus indexed)', max: 5, maxMB: 10,
    count: 'Scopus-indexed journal papers (NSCET affiliation): submitted = 2, accepted = 4, and 1 more when the annual target is met.', proof: 'First page, submission / acceptance mail, DOI, Scopus indexing proof',
    rule: 'Best paper: accepted or published = 4 | submitted = 2; annual target met = +1 (maximum 5)',
    pick: { label: 'Annual journal target met (judged at the year end)', options: [{ l: 'Yes (1 mark)', p: 1 }, { l: 'Not yet (0)', p: 0 }] },
    groups: [{ id: 'r', fields: [{ k: 'details', label: 'Paper title and journal' }, PERIOD_F, { k: 'status', label: 'Status', type: 'select', options: [{ l: 'Accepted or published (4 marks)', p: 4 }, { l: 'Submitted (2 marks)', p: 2 }] }] }],
    scoring: { kind: 'parts', parts: [{ group: 'r', kind: 'best', field: 'status' }, { kind: 'pick' }] } });
  const patent = code => ({ code, domain: 'II', title: 'Patent published or granted', max: 5, maxMB: 10,
    count: 'Patents with the R&D cell approval, for a product at TRL 6 or higher, every applicant and inventor from NSCET or NSCAS (otherwise the patent is not considered).', proof: 'Patent publication / grant, R&D cell approval',
    rule: 'Published = 2 | granted = 6, added; maximum 5',
    groups: [{ id: 'r', fields: [{ k: 'details', label: 'Title and application / patent no.' }, { k: 'status', label: 'Status', type: 'select', options: [{ l: 'Published (2 marks)', p: 2 }, { l: 'Granted (6 marks)', p: 6 }] },
      { k: 'rules', label: 'Approved by the R&D cell, TRL 6 or higher, all applicants and inventors from NSCET / NSCAS', type: 'select', options: O('Yes') }] }],
    scoring: { kind: 'points', field: 'status', bands: B5 } });
  const chapter = code => status(code, 'Book chapter', 5, 'A book chapter by a reputed publisher (NSCET affiliation).', 'Chapter first page, ISBN, publisher proof',
    [{ l: 'Published (5 marks)', p: 5 }, { l: 'Accepted / in press (2.5 marks)', p: 2.5 }], 'Chapter title and book', { maxMB: 10 });
  const supervisor = (code, scholars) => status(code, scholars ? 'Supervisor recognition or PhD scholars' : 'Supervisor recognition', 5,
    scholars ? 'Supervisor recognition applied or obtained, or a PhD scholar guided or awarded: the best one counts.' : 'Anna University supervisor recognition applied for or obtained.',
    'Application / recognition letter; scholar registration or award proof',
    [{ l: 'Supervisor recognition obtained (5 marks)', p: 5 }, { l: 'Supervisor recognition applied (5 marks)', p: 5 }, ...(scholars ? [{ l: 'PhD scholar guided (5 marks)', p: 5 }, { l: 'PhD scholar awarded (5 marks)', p: 5 }] : [])], 'Details');
  const reviewer = code => status(code, 'Reviewer for an SCI, SCIE or Scopus journal', 5, 'Reviewed a paper for an SCI / SCIE / Scopus-indexed journal.', 'Review invitation and completion mail / certificate',
    [{ l: 'Review done (5 marks)', p: 5 }], 'Journal');
  // industry-sponsored project or consultancy: the amount against the target, plus the PI / Co-PI marks by the sanctioned amount (slide 8)
  const project = (code, lakh) => ({ code, domain: 'IV', title: `Industry-sponsored project or consultancy (target Rs ${lakh},00,000)`, max: 10,
    count: 'Industry-sponsored projects and consultancy, internal and external, approved by the R&D cell. The amounts are added against the target. A PI also earns 1 / 2 / 4 marks and a Co-PI 0.5 / 1 / 2 per project, by its sanctioned amount (up to Rs 1 lakh / above 1 to 5 lakh / above 5 lakh), within the item maximum.',
    proof: 'Sanction order, fund receipt, R&D cell approval',
    rule: `Rs ${lakh},00,000 or more = 10 | less = 5 | none = 0; plus PI 1 / 2 / 4, Co-PI 0.5 / 1 / 2 per project; maximum 10`,
    groups: [{ id: 'r', fields: [{ k: 'details', label: 'Project / consultancy and industry or agency' }, { k: 'role', label: 'Your role', type: 'select', options: O('PI', 'Co-PI', 'Consultant') },
      { k: 'amount', label: 'Amount sanctioned / received (Rs)', type: 'number', min: 0 }, { k: 'rules', label: 'Approved by the R&D cell', type: 'select', options: O('Yes') }] }],
    scoring: { kind: 'project', field: 'amount', role: 'role', target: lakh * 100000 } });
  const college = code => status(code, 'College contribution', 5, 'Co-ordinator of a college event or of a cell activity, or an event organised.', 'Office order, event report',
    [{ l: 'Co-ordinator for an event (5 marks)', p: 5 }, { l: 'Cell activity co-ordinator (5 marks)', p: 5 }, { l: 'Event organised (5 marks)', p: 5 }], 'Event / cell and role');
  const admission = code => goal(code, 'Admission cell: admitting 5 students', 5, 'Students admitted through you (the same admission cannot be claimed by two faculty).', 'Admission office certificate',
    [{ k: 'student', label: 'Name of student' }, { k: 'dept', label: 'Dept' }, { k: 'reg', label: 'Application / reg no' }], null, 5, 'students');
  const deptC = code => status(code, 'Department contribution', 5, 'Co-ordinator for a department event.', 'Office order, event report', DONE(5), 'Event and role');
  const phd = code => status(code, 'PhD registration milestone for the semester', 5, 'The milestone due this semester: within 6 months of joining, research area and prospective supervisor identified; within 12 months, applied in the Anna University PhD admission cycle; within 24 months, PhD registered. (Current non-PhD faculty: 24 months from the start of these guidelines.)',
    'Supervisor consent, application, registration letter', [{ l: 'Milestone met (5 marks)', p: 5 }, { l: 'Partly met (2.5 marks)', p: 2.5 }], 'Milestone due and what was done', { phd: true });
  const cat = (code, title, max, count, proof, opts) => status(code, title, max, count, proof, opts || DONE(max), 'Details');
  const NEW = {
    ap: [result('I1', 20), improve('I2', 5, 5, 5), feedback('I3'),
      phd('II1'), confP('II2'), journal5('II3'),
      fdp('III1', 5), nptel('III2', 5), cat('III3', 'New teaching method or ICT tool', 5, 'One new teaching method or ICT tool used in your classes, with proof.', 'Report with screenshots / student work'),
      cat('IV1', 'Placement training sessions handled', 5, 'Soft skills, aptitude or technical placement training sessions you handled.', 'Training schedule and attendance'),
      cat('IV2', 'Industry visit or in-plant training organised', 3, 'An industry visit or in-plant training you organised.', 'Permission letter, report, attendance'),
      cat('IV3', 'Industry expert lecture arranged', 3, 'An industry expert lecture you arranged.', 'Invitation, report, attendance'),
      cat('IV4', 'Internships or placements facilitated through own contacts', 4, 'Internships or placements of students through your own industry contacts.', 'Offer / internship letters'),
      college('V1'), admission('V2'), deptC('V3')],
    app: [result('I1', 15), improve('I2', 5, 2.5, 2.5), feedback('I3'),
      confP('II1'), journal5('II2'), patent('II3'), chapter('II4'), supervisor('II5', false), reviewer('II6'),
      fdp('III1', 4), nptel('III2', 3), talk('III3', 3),
      project('IV1', 1), cat('IV2', 'Industry MoU activity, placement training or internships', 5, 'A joint activity under an industry MoU, placement training sessions handled, or internships / placements facilitated.', 'MoU, activity report, training schedule, offer letters',
        [{ l: 'Joint activity under an industry MoU (5 marks)', p: 5 }, { l: 'Placement training sessions handled (5 marks)', p: 5 }, { l: 'Internships or placements facilitated (5 marks)', p: 5 }]),
      college('V1'), admission('V2'), deptC('V3')],
    asp: [result('I1', 10), improve('I2', 5, 2.5, 2.5), feedback('I3'),
      confP('II1'), journalTarget('II2'), patent('II3'), chapter('II4'), supervisor('II5', true), reviewer('II6'),
      fdp('III1', 3), talk('III2', 4), nptel('III3', 3),
      project('IV1', 2), cat('IV2', 'Industry MoU signed or active, with one joint activity', 5, 'An industry MoU signed or active this semester, with at least one joint activity.', 'MoU, activity report'),
      cat('IV3', 'Placement training led for one batch', 3, 'You led the placement training of one batch.', 'Training schedule and attendance'),
      cat('IV4', 'Internships or placements facilitated', 2, 'Internships or placements of students you facilitated.', 'Offer / internship letters'),
      college('V1'), admission('V2'), deptC('V3')],
    prof: [result('I1', 5), improve('I2', 2.5, 1.25, 1.25), feedback('I3'),
      confP('II1'), journalTarget('II2'), patent('II3'), chapter('II4'), supervisor('II5', true), reviewer('II6'),
      talk('III1', 5), nptel('III2', 5),
      project('IV1', 3), cat('IV2', 'MoU with joint research or publication', 5, 'An industry / institution MoU with joint research or a joint publication.', 'MoU, paper / project proof'),
      cat('IV3', 'New industry tie-up for recruitment', 5, 'A new industry tie-up for student recruitment.', 'Tie-up letter / mail, drive details'),
      cat('IV4', 'Industry advisory or alumni-industry meet', 5, 'An industry advisory meeting or an alumni-industry meet you organised.', 'Minutes, report, attendance'),
      college('V1'), admission('V2'), deptC('V3'),
      cat('V4', 'National / international level event (as co-ordinator)', 5, 'A national or international level event you co-ordinated.', 'Brochure, report')],
  };
  // the mandatory items: missing any one places the semester in Falls short, whatever the score. The first three are answered by the faculty
  // and confirmed by the HoD; the last two follow from the marks.
  const GATES = [
    { key: 'classes', label: 'Classes taken: at least 80% of the classes assigned' },
    { key: 'coursefile', label: 'Course file ready and syllabus covered' },
    { key: 'internals', label: 'Internal tests and lab internals done, marks entered on time' },
    { key: 'catV', label: 'At least three Category V items done', auto: true },
    { key: 'phd', label: 'The PhD milestone due this semester met', auto: true, only: 'ap' }];
  const CHECKS_NEW = ['Proof checked for every claim; marks given full / half / zero as per the rules', 'Patent, project and Co-PI claims approved by the R&D cell',
    'University result and slow-learner figures checked against the records', 'Reason written for every mark changed'];
  // the appraisal periods: 2025-26 is one form for the year (the form above); from 2026-27 one form per semester. open = staff can start / fill it.
  const PERIODS = [
    { id: '2025-26', year: '2025-26', term: '', label: 'Academic Year 2025–26', full: '2025 to 2026', open: true },
    { id: '2026-27-S1', year: '2026-27', term: 'S1', label: '2026–27 Odd semester', full: 'Odd semester, 2026 to 2027', open: true },
    { id: '2026-27-S2', year: '2026-27', term: 'S2', label: '2026–27 Even semester', full: 'Even semester, 2026 to 2027', open: false }];
  const periodOf = (year, term = '') => PERIODS.find(p => p.year === year && p.term === (term || '')) || null;
  const periodById = id => PERIODS.find(p => p.id === id) || null;
  const isNewYear = year => year >= '2026-27';
  // the form of a staff appraisal: data.tpl = the designation of a 2026-27+ form (set by the server), none = the 2025-26 form
  const indOf = data => (data && NEW[data.tpl]) || IND;
  const domainsOf = data => (data && NEW[data.tpl] ? CATEGORIES : DOMAINS);

  const maxMB = ind => (ind && ind.maxMB) || DEFAULT_MB, MAX_MB_ANY = () => Math.max(DEFAULT_MB, ...[...IND, ...NEW.ap, ...NEW.app, ...NEW.asp, ...NEW.prof].map(i => i.maxMB || 0));
  const pad = n => String(n).padStart(2, '0');
  const hasProof = r => !!(r && r.file);
  const band = (bands, v) => { for (const [min, m] of bands) if (v >= min) return m; return 0; };
  // Dates are typed as a period, e.g. "1-12-2025 to 1-01-2026" (day-month-year, end not before start). Stored and shown as dd-mm-yyyy to dd-mm-yyyy.
  const parseDate = s => { const m = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(String(s || '').trim()); if (!m) return null; const d = +m[1], mo = +m[2], y = +m[3], t = Date.UTC(y, mo - 1, d), dt = new Date(t);
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d && y >= 2000 && y <= 2100 ? { d, mo, y, t } : null; };
  const parsePeriod = s => { const p = String(s || '').trim().split(/\s+to\s+/i); if (p.length !== 2) return null; const a = parseDate(p[0]), b = parseDate(p[1]); return a && b && b.t >= a.t ? [a, b] : null; };
  const isPeriod = s => !!parsePeriod(s);
  const fmt1 = x => pad(x.d) + '-' + pad(x.mo) + '-' + x.y;
  const normPeriod = s => { const p = parsePeriod(s); return p ? fmt1(p[0]) + ' to ' + fmt1(p[1]) : String(s || '').trim(); };
  const val = (r, k) => String(((r && r.v) || {})[k] ?? '').trim();
  const optOf = (f, v) => (f.options || []).find(o => o.l === v);

  const groupOf = (ind, r) => ind.groups.find(g => g.id === r.g) || ind.groups[0];
  const complete = (ind, r) => groupOf(ind, r).fields.every(f => val(r, f.k) !== '' && (f.type !== 'period' || isPeriod(val(r, f.k))));
  const started = r => !!r.file || Object.values(r.v || {}).some(x => String(x).trim() !== '');
  // rows in filing order: group by group, as entered
  function rowsOf(ind, d) {
    if (d && d.removed) return [];                     // the faculty removed this section: no entries, no proofs
    const all = (d && d.rows) || [], out = [];
    for (const g of ind.groups) for (const r of all) if ((r.g || ind.groups[0].id) === g.id) out.push(r);
    return out;
  }

  // One scoring rule applied to the given rows -> {marks, avg}. Rows already filtered to complete ones.
  function calc(ind, d, rows, sc) {
    if (sc.kind === 'avg') {
      const v = rows.map(r => parseFloat(val(r, sc.field))).filter(x => isFinite(x));
      return v.length ? (a => ({ marks: band(sc.bands, a), avg: a }))(Math.round(v.reduce((a, b) => a + b, 0) / v.length)) : { marks: 0, avg: null };     // average of ALL subjects
    }
    if (sc.kind === 'count') return { marks: band(sc.bands, rows.length), avg: null };
    if (sc.kind === 'sum') return { marks: band(sc.bands, rows.reduce((a, r) => a + (parseFloat(val(r, sc.field)) || 0), 0)), avg: null };
    if (sc.kind === 'points') {
      let pts = 0; const capped = {};
      for (const r of rows) {
        const g = groupOf(ind, r), f = g.fields.find(x => x.k === sc.field), o = f && optOf(f, val(r, sc.field)), p = o ? o.p : g.pts || 0;
        if (o && o.cap) capped[o.l] = { sum: ((capped[o.l] || {}).sum || 0) + p, cap: o.cap }; else pts += p;
      }
      for (const c of Object.values(capped)) pts += Math.min(c.sum, c.cap);        // e.g. research-guidance papers: 1 point each, at most 4
      return { marks: band(sc.bands, pts), avg: null };
    }
    if (sc.kind === 'best') {
      const g = ind.groups.find(x => x.id === sc.group) || ind.groups[0], f = g.fields.find(x => x.k === sc.field);
      return { marks: Math.max(0, ...rows.map(r => (optOf(f, val(r, sc.field)) || { p: 0 }).p)), avg: null };
    }
    if (sc.kind === 'pick') return { marks: (ind.pick.options.find(o => o.l === d.pick) || { p: 0 }).p, avg: null };
    if (sc.kind === 'value') {            // one figure typed (a %, a count, an amount) scored on the bands; percentages are rounded to a whole number
      const v = parseFloat(val(rows[0], sc.field)), x = sc.round ? Math.round(v) : v;
      return isFinite(x) ? { marks: band(sc.bands, x), avg: null } : { marks: 0, avg: null };
    }
    if (sc.kind === 'target') {           // Marks = Max × (Achieved ÷ Agreed target), capped at Max, to one decimal
      const a = parseFloat(val(rows[0], sc.achieved)), t = parseFloat(val(rows[0], sc.target));
      return { marks: isFinite(a) && isFinite(t) && t > 0 ? Math.min(ind.max, Math.round(ind.max * Math.max(a, 0) / t * 10) / 10) : 0, avg: null };
    }
    // 2026-27 items
    if (sc.kind === 'result') {           // each course full (90%+, or at / above the university average) / half (75-89%) / 0; the average of the courses
      const f = rows.map(r => { const p = parseFloat(val(r, sc.field)), u = parseFloat(val(r, sc.avg)); return !isFinite(p) ? null : p >= 90 || (isFinite(u) && p >= u) ? 1 : p >= 75 ? 0.5 : 0; }).filter(x => x != null);
      return { marks: f.length ? h2(ind.max * f.reduce((a, b) => a + b, 0) / f.length) : 0, avg: null };
    }
    if (sc.kind === 'ratio') {            // share of the counted (slow learners who improved): full / half / 0
      const n = rows.reduce((a, r) => a + (parseFloat(val(r, sc.num)) || 0), 0), d = rows.reduce((a, r) => a + (parseFloat(val(r, sc.den)) || 0), 0), p = d > 0 ? Math.min(n, d) / d * 100 : null;
      return { marks: p == null ? 0 : p >= sc.full ? sc.max : p >= sc.half ? half(sc.max) : 0, avg: null };
    }
    if (sc.kind === 'scale') {            // the average score on the scale, as marks out of the item maximum
      const v = rows.map(r => parseFloat(val(r, sc.field))).filter(x => isFinite(x));
      return { marks: v.length ? h2(ind.max * Math.min(sc.of, v.reduce((a, b) => a + b, 0) / v.length) / sc.of) : 0, avg: null };
    }
    if (sc.kind === 'goal') {             // the total (of a field, or the number of rows) against the target: reached = full, part of it = half
      const t = sc.field ? rows.reduce((a, r) => a + (parseFloat(val(r, sc.field)) || 0), 0) : rows.length;
      return { marks: t >= sc.target ? ind.max : t > 0 ? half(ind.max) : 0, avg: null };
    }
    if (sc.kind === 'project') {          // amounts against the target, plus PI / Co-PI marks per project by its amount (slide 8)
      const amt = r => parseFloat(val(r, sc.field)) || 0, t = rows.reduce((a, r) => a + amt(r), 0), tier = a => (a > 500000 ? 2 : a > 100000 ? 1 : 0);
      const extra = rows.reduce((a, r) => a + ({ PI: [1, 2, 4], 'Co-PI': [0.5, 1, 2] }[val(r, sc.role)] || [0, 0, 0])[tier(amt(r))], 0);
      return { marks: h2((t >= sc.target ? ind.max : t > 0 ? half(ind.max) : 0) + (t > 0 ? extra : 0)), avg: null };
    }
    if (sc.kind === 'parts') {            // sections made of several lists: the marks of the parts are added
      let marks = 0;
      for (const part of sc.parts) marks += calc(ind, d, rows.filter(r => groupOf(ind, r).id === part.group), part).marks;
      return { marks, avg: null };
    }
    return { marks: 0, avg: null };
  }

  // Marks are calculated here, never typed. Only rows with every field filled count; marks above 0 need at least one attached proof.
  // The result never exceeds the section maximum.
  function score(ind, d) {
    d = d || {};
    if (d.removed) return { marks: 0, avg: null, warn: '' };      // removed by the faculty (nothing to claim): 0 marks
    const active = ind.gate && d.gate !== 'Yes' ? [] : rowsOf(ind, d);      // A2: rows only count when the answer is Yes
    const rows = active.filter(r => complete(ind, r));
    let { marks, avg } = calc(ind, d, rows, ind.scoring);
    marks = Math.min(marks, ind.max);
    const notes = [];
    if (marks > 0 && !active.some(hasProof)) { notes.push('No proof attached – 0 marks will be counted.'); marks = 0; }
    const partial = active.filter(r => started(r) && !complete(ind, r) && !(ind.groups[0].proofOnly)).length;
    if (partial) notes.push(`${partial} row(s) with an empty field are not counted.`);
    return { marks, avg, warn: notes.join(' ') };
  }

  // Text for one row, used in the PDF and the proof index. Dates are shown dd-mm-yyyy.
  function rowText(ind, d, r) {
    const g = groupOf(ind, r);
    if (g.proofOnly) return `${ind.pick.label}: ${(d && d.pick) || ''}`;
    const parts = g.fields.map(f => { let v = val(r, f.k); if (!v) return ''; if (f.type === 'period') v = normPeriod(v); return (f.pre || '') + v + (f.suffix || ''); }).filter(Boolean);
    return (g.label ? (g.tag || g.label) + ': ' : '') + parts.join('; ');
  }
  const rowDate = (ind, r) => { const f = groupOf(ind, r).fields.find(x => x.type === 'period'); return f ? normPeriod(val(r, f.k)) : ''; };

  const when = at => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(at)).map(x => [x.type, x.value])); return p.day + '-' + p.month + '-' + p.year + ' ' + p.hour + ':' + p.minute + ' IST'; };
  // The text of a section as the faculty entered it, one line per entry with its proof number (or [no proof]). Used by the PDF and the Google Sheet.
  function entryLines(ind, d, refOf) {
    d = d || {}; const out = [], sc = score(ind, d);
    if (d.removed) return ['Section removed by the faculty – nothing to claim here (0 marks)'];
    if (ind.gate) out.push(`${ind.gate.label} ${d.gate || ''}`);
    if (ind.pick) out.push(`${ind.pick.label}: ${d.pick || ''}`);
    if (!(ind.gate && d.gate !== 'Yes') && !ind.groups[0].proofOnly) for (const r of rowsOf(ind, d)) out.push(`• [${refOf.get(r) || 'no proof'}] ${rowText(ind, d, r)}`);
    if (sc.avg != null) out.push(`Average pass %: ${sc.avg}`);
    return out;
  }

  // the scored sections of any form: what is still missing (every * is compulsory)
  function indProblems(inds, data, add) {
    for (const ind of inds) {
      const d = (data.ind || {})[ind.code] || {}, id = 'ind-' + ind.code, tag = ind.code + ' ' + ind.title.split(' (')[0];
      if (d.removed) continue;                                          // removed by the faculty: nothing to fill, nothing to prove
      if (ind.gate) {
        if (d.gate !== 'Yes' && d.gate !== 'No') { add(id, tag + ' – answer "' + ind.gate.label + '" (Yes / No)'); continue; }
        if (d.gate === 'No') continue;                                  // nothing to claim: the section is complete
      }
      if (ind.pick && !ind.pick.options.some(o => o.l === d.pick)) add(id, tag + ' – choose ' + ind.pick.label);
      const rows = rowsOf(ind, d);
      for (const g of ind.groups) {
        if (g.proofOnly) continue;
        if (!rows.some(r => groupOf(ind, r) === g && complete(ind, r))) add(id, tag + (g.label ? ' (' + g.label + ')' : '') + ' – fill in at least one row');
      }
      if (rows.some(r => started(r) && !complete(ind, r) && !groupOf(ind, r).proofOnly)) add(id, tag + ' – a row has an empty or invalid field');
      if (!rows.some(hasProof)) add(id, tag + ' – attach a proof');
    }
  }
  // the same for a HoD / Vice Principal / Principal / support-staff form (forms.js): Part I, the scored sections, the self-review, the declaration
  function problemsFor(form, data) {
    const out = [], add = (id, text) => out.push({ id, text }), p1 = data.p1 || {};
    if (form.optional) return out;                                     // a form with nothing compulsory (HoD): empty sections just get 0 marks
    for (const f of form.p1) if (!f.optional && !f.value && !(f.type === 'period' ? isPeriod(p1[f.k]) : String(p1[f.k] || '').trim())) add('part1', 'Part I – ' + f.label);
    indProblems(form.ind, data, add);
    for (const [k, l] of form.selfReview || []) if (!String(((data.self || {})[k]) || '').trim()) add('selfreview', 'Self-review – ' + l);
    if (!data.declared) add('declaration', 'Declaration – tick it');
    return out;
  }

  // Everything marked * is compulsory. Returns what is still missing as [{id, text}] (id = the page section to jump to); [] = ready to export.
  function problems(data) {
    const out = [], add = (id, text) => out.push({ id, text }), p1 = data.p1 || {}, p3 = data.p3 || {}, inds = indOf(data);
    for (const [k, l] of [['name', 'Name'], ['designation', 'Designation'], ['dept', 'Department'], ['workload', 'Workload (hrs/week)'], ['courses', 'Courses handled'], ['duties', 'Other approved duties']])
      if (k === 'dept' ? !deptOf(p1.dept) : !String(p1[k] || '').trim()) add('part1', 'Part I – ' + l);
    if (inds === IND) indProblems(IND, data, add);
    else {   // 2026-27: an item not done is simply 0; a row started but not finished is pointed out; the mandatory items must be answered
      for (const ind of inds) if (rowsOf(ind, (data.ind || {})[ind.code]).some(r => started(r) && !complete(ind, r))) add('ind-' + ind.code, ind.code + ' ' + ind.title + ' – a row has an empty or invalid field (fill it in or remove it)');
      for (const g of GATES) if (!g.auto && !['Yes', 'No'].includes((data.gates || {})[g.key])) add('gates', 'Mandatory items – ' + g.label);
    }
    for (const [b, l] of [['dept', 'Department'], ['clg', 'College']])
      if (!String(((p3.next || {})[b]) || '').trim()) add('part3', 'Part III – Planned contribution for the next academic year – ' + l);
    if (!data.declared) add('part5', 'Part V – tick the declaration');
    return out;
  }

  // Marks at each level: self (calculated) > HoD > Principal > Secretary. A reviewer's marks are in data.hod / data.principal / data.secretary
  // as { ind: { A1: { marks, remark } }, overall: 'remark' }; the latest level that set a section's mark decides its final mark.
  const LEVELS = ['hod', 'vp', 'principal', 'secretary', 'admin'];   // the Super Admin last: their mark, where they set one, is final
  // the logins (staff have none) and the kinds of appraisal; each role except the Secretary fills an appraisal of its own kind
  const ROLES = { hod: 'HoD', vp: 'Vice Principal', principal: 'Principal', secretary: 'Secretary', po: 'Placement Officer', pc: 'Placement Co-ordinator', librarian: 'Librarian', pd: 'Physical Director', admin: 'Super Admin' };
  const KINDS = ['staff', 'hod', 'vp', 'principal', 'po', 'pc', 'librarian', 'pd'];
  const markOf = (data, lv, ind) => { const m = ((((data || {})[lv] || {}).ind || {})[ind.code] || {}).marks; return m === '' || m == null || isNaN(+m) ? null : Math.min(Math.max(+m, 0), ind.max); };
  // rows[code] = { self, hod, principal, secretary, final }; after = the total after each level (after.hod = total once the HoD's marks count)
  function totals(data, inds = indOf(data)) {
    const dom = {}, rows = {}, after = Object.fromEntries(['self', ...LEVELS].map(l => [l, 0])); let self = 0, final = 0;
    for (const ind of inds) {
      const r = rows[ind.code] = { self: score(ind, (data.ind || {})[ind.code]).marks };
      let cur = r.self; after.self += cur;
      for (const lv of LEVELS) { r[lv] = markOf(data, lv, ind); if (r[lv] != null) cur = r[lv]; after[lv] += cur; }
      r.final = cur;
      const x = dom[ind.domain] = dom[ind.domain] || { max: 0, self: 0, final: 0 };
      x.max += ind.max; x.self += r.self; x.final += r.final; self += r.self; final += r.final;
    }
    return { rows, dom, self, final, after };
  }

  // The deviation between the given marks and the edited marks:
  //   changes  – every section a reviewer changed: { code, title, level, before, after, change, remark } (before = the mark just before that level)
  //   levels   – per reviewer who changed something: { level, before, after, change, sections: [codes] } (totals before and after their changes)
  //   overall  – { before: self total, after: final total, change }
  function deviation(data, inds = indOf(data)) {
    const t = totals(data, inds), changes = [], levels = [];
    let prevLv = 'self';
    for (const lv of LEVELS) {
      const mine = [];
      for (const ind of inds) {
        const r = t.rows[ind.code]; if (r[lv] == null) continue;
        const before = [r.self, ...LEVELS.map(l => r[l])].slice(0, LEVELS.indexOf(lv) + 1).reduce((v, x) => (x == null ? v : x));   // the mark the earlier levels left
        if (r[lv] === before) continue;
        mine.push(ind.code);
        changes.push({ code: ind.code, title: ind.title, level: lv, before, after: r[lv], change: r[lv] - before, remark: ((((data[lv] || {}).ind || {})[ind.code] || {}).remark) || '' });
      }
      if (mine.length) levels.push({ level: lv, before: t.after[prevLv], after: t.after[lv], change: t.after[lv] - t.after[prevLv], sections: mine });
      prevLv = lv;
    }
    return { changes, levels, overall: { before: t.self, after: t.final, change: t.final - t.self } };
  }

  // The department x section grid of the dashboard: one colour per band of the share of the maximum (red = very weak ... green = strong)
  const HEAT = [{ to: 20, color: '#d03b3b', ink: '#ffffff', label: 'Very weak' }, { to: 40, color: '#ec835a', ink: '#0b0b0b', label: 'Weak' },
    { to: 60, color: '#fab219', ink: '#0b0b0b', label: 'Average' }, { to: 80, color: '#7cc47f', ink: '#0b0b0b', label: 'Good' }, { to: Infinity, color: '#1e8e3e', ink: '#ffffff', label: 'Strong' }];
  const heatOf = v => HEAT.find(b => v < b.to);
  // the report: its sort orders (forms not submitted yet always last), and the status words of the staff and HoD reports: Approved (submitted,
  // proceeded by the HoD or finalised) or Not Approved (still being filled)
  const REPORT_SORTS = { list: 'List order', 'final-desc': 'Final score: high to low', 'final-asc': 'Final score: low to high', 'self-desc': 'Self score: high to low', 'self-asc': 'Self score: low to high' };
  function sortReport(rows, by) {   // rows: [{ self, final, name }] (self == null = not submitted yet)
    const [k, dir] = String(by || '').split('-'); if (!['final', 'self'].includes(k)) return rows.slice();
    return rows.slice().sort((a, b) => (a.self == null) - (b.self == null) || (dir === 'asc' ? 1 : -1) * ((a[k] ?? 0) - (b[k] ?? 0)) || String(a.name).localeCompare(String(b.name)));
  }
  const reportStatus = (kind, status, words) => (kind === 'staff' || kind === 'hod' ? (status === 'draft' ? 'Not Approved' : 'Approved') : words[status] || status);

  // The stronger and weaker sections of an appraisal: the highest / lowest share of the section's maximum in the final marks
  // (rows = totals().rows; every tie is listed). When all sections have the same share there is neither.
  function strengths(rows, inds = IND) {
    const s = inds.map(i => ({ code: i.code, title: i.title, max: i.max, marks: rows[i.code].final, share: rows[i.code].final / i.max }));
    const hi = Math.max(...s.map(x => x.share)), lo = Math.min(...s.map(x => x.share));
    return hi === lo ? { strong: [], weak: [] } : { strong: s.filter(x => x.share === hi), weak: s.filter(x => x.share === lo) };
  }

  // 2026-27: the mandatory items of an appraisal: [{ key, label, auto, staff, hod, ok }]. The faculty answers the first three, the HoD confirms
  // them (review notes 'gate:<key>', which win); the last two follow from the final marks. notes = { 'gate:classes': { answer } }.
  function gatesOf(data, notes = {}, t = totals(data)) {
    const inds = indOf(data), catV = inds.filter(i => i.domain === 'V' && t.rows[i.code].final > 0).length, need = Math.min(3, inds.filter(i => i.domain === 'V').length), ph = inds.find(i => i.phd);
    return GATES.filter(g => !g.only || g.only === data.tpl).map(g => {
      if (g.key === 'catV') return { ...g, ok: catV >= need, staff: catV + ' done' };
      if (g.key === 'phd') return { ...g, ok: !!ph && t.rows[ph.code].final > 0, staff: ph && t.rows[ph.code].final > 0 ? 'Yes' : 'No' };
      const staff = (data.gates || {})[g.key] || '', hod = ((notes['gate:' + g.key]) || {}).answer || '';
      return { ...g, staff, hod, ok: (hod || staff) === 'Yes' };
    });
  }
  // 2026-27: the outcome band of a semester. Below 60 = Falls short, 60-79 = Meets, 80+ = Exceeds (which also needs half of the Research &
  // Guidance marks); any mandatory item missed = Falls short whatever the score. null for a 2025-26 form.
  const BANDS = ['Falls short', 'Meets', 'Exceeds'];
  function outcome(data, notes = {}) {
    if (indOf(data) === IND) return null;
    const t = totals(data), gates = gatesOf(data, notes, t), missed = gates.filter(g => !g.ok), res = t.dom.II || { max: 0, final: 0 };
    const band = missed.length || t.final < 60 ? 'Falls short' : t.final >= 80 && res.final >= res.max / 2 ? 'Exceeds' : 'Meets';
    return { band, total: t.final, gates, missed: missed.map(g => g.label), research: { marks: res.final, max: res.max } };
  }

  // Ordered proof list: only rows with a file get a number (A1-01, A1-02 ... no gaps), in filing order A1..E4.
  function proofs(data, inds = indOf(data)) {
    const list = [];
    for (const ind of inds) {
      const d = (data.ind || {})[ind.code] || {}; let n = 0;
      if (ind.gate && d.gate !== 'Yes') continue;
      for (const r of rowsOf(ind, d)) if (hasProof(r)) list.push({ ref: ind.code + '-' + pad(++n), code: ind.code, e: r, desc: rowText(ind, d, r), date: rowDate(ind, r) });
    }
    return list;
  }

  const api = { CATEGORIES, DESIGNATIONS, NEW, GATES, CHECKS_NEW, PERIODS, periodOf, periodById, isNewYear, indOf, domainsOf, gatesOf, outcome, BANDS, DEPARTMENTS, deptOf, maxMB, MAX_MB_ANY, YEAR, YEAR_LABEL, YEAR_FULL, IND, DOMAINS, CHECKS, LEVELS, ROLES, KINDS, pad, score, totals, deviation, strengths, HEAT, heatOf, REPORT_SORTS, sortReport, reportStatus, proofs, problems, problemsFor, when, entryLines, hasProof, rowsOf, rowText, rowDate, normPeriod, isPeriod, parseDate, complete, started, groupOf, val };
  if (typeof module !== 'undefined') module.exports = api; else root.CFG = api;
})(typeof window !== 'undefined' ? window : globalThis);
