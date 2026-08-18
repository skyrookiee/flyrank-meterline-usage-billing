                                                                       
  
                                                                        
                                                                      
             
  
                                                                               
                                                                             
                                                                        
                                                            

CREATE TABLE provider_events (
  id                uuid                      PRIMARY KEY DEFAULT gen_random_uuid(),
  provider          text                      NOT NULL,
  provider_event_id text                      NOT NULL,
  event_type        text                      NOT NULL,
  signature_valid   boolean                   NOT NULL,
  outcome           provider_event_outcome   NOT NULL,
  payload           jsonb                     NOT NULL,
  received_at       timestamptz               NOT NULL DEFAULT now(),
  processed_at      timestamptz,
  CONSTRAINT provider_events_provider_valid CHECK (provider IN ('stripe'))
);

                                                  
CREATE UNIQUE INDEX provider_events_provider_event_id
  ON provider_events (provider, provider_event_id);

CREATE TABLE job_runs (
  id            uuid      PRIMARY KEY DEFAULT gen_random_uuid(),
  job_name      text      NOT NULL,
  status        job_status NOT NULL,
  attempt       integer   NOT NULL,
  started_at    timestamptz NOT NULL DEFAULT now(),
  finished_at   timestamptz,
  error_code    text,
  error_message text,
  CONSTRAINT job_runs_attempt_positive CHECK (attempt >= 1)
);

CREATE INDEX job_runs_recent_idx ON job_runs (job_name, started_at DESC);

CREATE TABLE reconciliation_issues (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id      uuid        NOT NULL REFERENCES tenants (id) ON DELETE RESTRICT,
  issue_type     text        NOT NULL,
  expected_state jsonb       NOT NULL,
  actual_state   jsonb       NOT NULL,
  status         issue_status NOT NULL DEFAULT 'open',
  detected_at    timestamptz NOT NULL DEFAULT now(),
  resolved_at    timestamptz
);

CREATE INDEX reconciliation_issues_tenant_idx ON reconciliation_issues (tenant_id, status);

CREATE TABLE alerts (
  id         uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id  uuid          REFERENCES tenants (id) ON DELETE SET NULL,
  alert_type text          NOT NULL,
  severity   alert_severity NOT NULL,
  message    text          NOT NULL,
  status     alert_status  NOT NULL DEFAULT 'open',
  created_at timestamptz   NOT NULL DEFAULT now()
);

CREATE INDEX alerts_status_idx ON alerts (status, created_at DESC);
