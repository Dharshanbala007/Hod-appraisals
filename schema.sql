-- NSCET Appraisal (the staff site and the leaders' site share this database): the MySQL 8+ / MariaDB 10.5+ tables.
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

CREATE TABLE IF NOT EXISTS accounts (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, username VARCHAR(40) NOT NULL, name VARCHAR(100) NOT NULL,
  role ENUM('hod', 'vp', 'principal', 'secretary', 'po', 'pc', 'librarian', 'pd', 'admin') NOT NULL, dept VARCHAR(10) NULL, password_hash VARCHAR(255) NOT NULL, active TINYINT(1) NOT NULL DEFAULT 1, must_change TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE KEY username (username)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS staff (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, code VARCHAR(10) NOT NULL, name VARCHAR(100) NOT NULL DEFAULT '',
  designation VARCHAR(100) NOT NULL DEFAULT '', dept VARCHAR(10) NOT NULL DEFAULT '', created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE KEY code (code), KEY by_dept (dept)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS appraisals (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, kind ENUM('staff', 'hod', 'vp', 'principal', 'po', 'pc', 'librarian', 'pd') NOT NULL, owner VARCHAR(40) NOT NULL,
  staff_id INT UNSIGNED NULL, account_id INT UNSIGNED NULL, year CHAR(7) NOT NULL, term VARCHAR(2) NOT NULL DEFAULT '', template VARCHAR(10) NOT NULL DEFAULT '',
  name VARCHAR(100) NOT NULL DEFAULT '', designation VARCHAR(100) NOT NULL DEFAULT '', dept VARCHAR(10) NOT NULL DEFAULT '', details JSON NULL,
  declared TINYINT(1) NOT NULL DEFAULT 0, status ENUM('draft','submitted','proceeded','finalised') NOT NULL DEFAULT 'draft',
  self_total DECIMAL(6,2) NULL, final_total DECIMAL(6,2) NULL, outcome VARCHAR(20) NULL, submitted_at DATETIME NULL, proceeded_at DATETIME NULL, proceeded_by VARCHAR(40) NULL,
  finalised_at DATETIME NULL, finalised_by VARCHAR(40) NULL, recorded TINYINT(1) NOT NULL DEFAULT 0, removed_at DATETIME NULL, removed_by VARCHAR(40) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY one_per_period (kind, owner, year, term), KEY by_dept (dept, kind), KEY by_period (year, term),
  CONSTRAINT fk_appraisal_staff FOREIGN KEY (staff_id) REFERENCES staff (id) ON DELETE SET NULL,
  CONSTRAINT fk_appraisal_account FOREIGN KEY (account_id) REFERENCES accounts (id) ON DELETE SET NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS appraisal_sections (appraisal_id INT UNSIGNED NOT NULL, code VARCHAR(10) NOT NULL, removed TINYINT(1) NOT NULL DEFAULT 0,
  gate VARCHAR(3) NULL, pick VARCHAR(300) NULL, self_marks DECIMAL(6,2) NOT NULL DEFAULT 0, PRIMARY KEY (appraisal_id, code),
  CONSTRAINT fk_section_appraisal FOREIGN KEY (appraisal_id) REFERENCES appraisals (id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS files (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, appraisal_id INT UNSIGNED NOT NULL, name VARCHAR(200) NOT NULL, mime VARCHAR(40) NOT NULL,
  size INT UNSIGNED NOT NULL, pages SMALLINT UNSIGNED NOT NULL DEFAULT 1, sha256 CHAR(64) NOT NULL, content LONGBLOB NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, KEY by_appraisal (appraisal_id, sha256),
  CONSTRAINT fk_file_appraisal FOREIGN KEY (appraisal_id) REFERENCES appraisals (id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS appraisal_entries (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, appraisal_id INT UNSIGNED NOT NULL, code VARCHAR(10) NOT NULL,
  grp VARCHAR(20) NOT NULL, pos SMALLINT UNSIGNED NOT NULL, fields JSON NOT NULL, file_id INT UNSIGNED NULL, KEY by_section (appraisal_id, code, pos),
  CONSTRAINT fk_entry_appraisal FOREIGN KEY (appraisal_id) REFERENCES appraisals (id) ON DELETE CASCADE,
  CONSTRAINT fk_entry_file FOREIGN KEY (file_id) REFERENCES files (id) ON DELETE SET NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS review_marks (appraisal_id INT UNSIGNED NOT NULL, stage ENUM('hod', 'vp', 'principal', 'secretary', 'admin') NOT NULL, section VARCHAR(10) NOT NULL,
  marks DECIMAL(6,2) NULL, remark TEXT NULL, updated_by VARCHAR(40) NOT NULL, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (appraisal_id, stage, section), CONSTRAINT fk_marks_appraisal FOREIGN KEY (appraisal_id) REFERENCES appraisals (id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS review_notes (appraisal_id INT UNSIGNED NOT NULL, note_key VARCHAR(40) NOT NULL, answer ENUM('Yes','No') NULL, text TEXT NULL,
  updated_by VARCHAR(40) NOT NULL, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (appraisal_id, note_key),
  CONSTRAINT fk_notes_appraisal FOREIGN KEY (appraisal_id) REFERENCES appraisals (id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_log (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, who VARCHAR(40) NOT NULL,
  action VARCHAR(40) NOT NULL, appraisal_id INT UNSIGNED NULL, detail TEXT NULL, KEY by_appraisal (appraisal_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
