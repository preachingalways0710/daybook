-- Daybook sync tables (MariaDB / MySQL). setup.php runs this for you.
CREATE TABLE IF NOT EXISTS #__users (
  id CHAR(36) NOT NULL PRIMARY KEY,
  email VARCHAR(190) NOT NULL UNIQUE,
  pass_hash VARCHAR(255) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS #__sessions (
  token_hash CHAR(64) NOT NULL PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  label VARCHAR(100) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_used DATETIME NULL,
  KEY (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- One row per Daybook record (task, project, area, heading, tag, note, folder).
-- `data` is the record as the app stores it, with per-field clocks.
-- `seq` goes up on every change, so a device asks for "everything after seq N".
CREATE TABLE IF NOT EXISTS #__records (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  owner_id CHAR(36) NOT NULL,
  type VARCHAR(16) NOT NULL,
  scope VARCHAR(64) NULL,
  seq BIGINT NOT NULL,
  data LONGTEXT NOT NULL,
  KEY (seq), KEY (scope), KEY (owner_id, seq)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Shared projects: the owner invites someone by email.
CREATE TABLE IF NOT EXISTS #__project_members (
  project_id VARCHAR(64) NOT NULL,
  email VARCHAR(190) NOT NULL,
  invited_by CHAR(36) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (project_id, email), KEY (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS #__counter (
  id TINYINT NOT NULL PRIMARY KEY,
  seq BIGINT NOT NULL
) ENGINE=InnoDB;
INSERT IGNORE INTO #__counter VALUES (1, 0);

-- Claude connector sign-in (OAuth 2.1 with PKCE). Access tokens are rows in
-- sessions (label "<client> (connector)"), so revoking one in Settings signs it out.
CREATE TABLE IF NOT EXISTS #__oauth_clients (
  client_id VARCHAR(64) NOT NULL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  redirect_uris TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS #__oauth_codes (
  code_hash CHAR(64) NOT NULL PRIMARY KEY,
  client_id VARCHAR(64) NOT NULL,
  user_id CHAR(36) NOT NULL,
  redirect_uri TEXT NOT NULL,
  challenge VARCHAR(128) NOT NULL,
  expires_at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS #__oauth_refresh (
  token_hash CHAR(64) NOT NULL PRIMARY KEY,
  client_id VARCHAR(64) NOT NULL,
  user_id CHAR(36) NOT NULL,
  session_hash CHAR(64) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Invite links: anyone with the code can join that project (for 30 days).
CREATE TABLE IF NOT EXISTS #__invites (
  code CHAR(32) NOT NULL PRIMARY KEY,
  project_id VARCHAR(64) NOT NULL,
  created_by CHAR(36) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Who may create an account besides invited people: emails the owner allowed,
-- or anyone when the 'open_signup' setting is '1' (off by default).
CREATE TABLE IF NOT EXISTS #__allowed (
  email VARCHAR(190) NOT NULL PRIMARY KEY,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS #__settings (
  name VARCHAR(64) NOT NULL PRIMARY KEY,
  value TEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Direct account handoffs, including account-addressed Waiting On tasks.
-- Project assignees still rely on project membership for access.
CREATE TABLE IF NOT EXISTS #__handoffs (
  task_id VARCHAR(64) NOT NULL PRIMARY KEY,
  recipient CHAR(36) NOT NULL,
  KEY (recipient)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
