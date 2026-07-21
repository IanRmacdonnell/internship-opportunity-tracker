-- Opportunity OS relational contract. Authentication providers map their stable
-- subject identifier to app_users.provider_subject before setting app.user_id.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE app_users (
  user_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_subject text NOT NULL UNIQUE,
  email text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE workspaces (
  workspace_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES app_users(user_id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT 'Internship search',
  revision bigint NOT NULL DEFAULT 0 CHECK (revision >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE opportunities (
  opportunity_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(workspace_id) ON DELETE CASCADE,
  company text NOT NULL,
  role text NOT NULL,
  lane text NOT NULL,
  status text NOT NULL CHECK (status IN ('Watching','Ready','Applied','Interviewing','Offer','Closed')),
  posted_date date,
  deadline date,
  factors jsonb NOT NULL DEFAULT '{}'::jsonb,
  next_action text NOT NULL DEFAULT '',
  source_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE opportunity_events (
  event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(workspace_id) ON DELETE CASCADE,
  opportunity_id uuid REFERENCES opportunities(opportunity_id) ON DELETE SET NULL,
  event_type text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE reminders (
  reminder_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(workspace_id) ON DELETE CASCADE,
  opportunity_id uuid REFERENCES opportunities(opportunity_id) ON DELETE CASCADE,
  remind_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','cancelled','failed')),
  idempotency_key text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE imports (
  import_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(workspace_id) ON DELETE CASCADE,
  source_type text NOT NULL,
  source_sha256 text NOT NULL,
  accepted_rows integer NOT NULL DEFAULT 0,
  rejected_rows integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX opportunities_workspace_status_idx ON opportunities(workspace_id, status);
CREATE INDEX opportunity_events_workspace_time_idx ON opportunity_events(workspace_id, occurred_at DESC);
CREATE INDEX reminders_pending_time_idx ON reminders(remind_at) WHERE status = 'pending';

ALTER TABLE workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE opportunity_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE imports ENABLE ROW LEVEL SECURITY;

CREATE POLICY workspace_owner_policy ON workspaces USING (owner_user_id = current_setting('app.user_id', true)::uuid) WITH CHECK (owner_user_id = current_setting('app.user_id', true)::uuid);
CREATE POLICY opportunity_owner_policy ON opportunities USING (workspace_id IN (SELECT workspace_id FROM workspaces WHERE owner_user_id = current_setting('app.user_id', true)::uuid)) WITH CHECK (workspace_id IN (SELECT workspace_id FROM workspaces WHERE owner_user_id = current_setting('app.user_id', true)::uuid));
CREATE POLICY event_owner_policy ON opportunity_events USING (workspace_id IN (SELECT workspace_id FROM workspaces WHERE owner_user_id = current_setting('app.user_id', true)::uuid)) WITH CHECK (workspace_id IN (SELECT workspace_id FROM workspaces WHERE owner_user_id = current_setting('app.user_id', true)::uuid));
CREATE POLICY reminder_owner_policy ON reminders USING (workspace_id IN (SELECT workspace_id FROM workspaces WHERE owner_user_id = current_setting('app.user_id', true)::uuid)) WITH CHECK (workspace_id IN (SELECT workspace_id FROM workspaces WHERE owner_user_id = current_setting('app.user_id', true)::uuid));
CREATE POLICY import_owner_policy ON imports USING (workspace_id IN (SELECT workspace_id FROM workspaces WHERE owner_user_id = current_setting('app.user_id', true)::uuid)) WITH CHECK (workspace_id IN (SELECT workspace_id FROM workspaces WHERE owner_user_id = current_setting('app.user_id', true)::uuid));
