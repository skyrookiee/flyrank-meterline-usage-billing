                      
  
                                                                                     
                                                                                   
                                                                                        
          
  
                                                                                     
                                                                                      
                         

CREATE TABLE outbox (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       uuid        REFERENCES tenants (id) ON DELETE SET NULL,
  kind            text        NOT NULL,
  payload         jsonb       NOT NULL,
  status          text        NOT NULL DEFAULT 'pending',
  attempts        integer     NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  last_error      text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  delivered_at    timestamptz,
  CONSTRAINT outbox_status_valid CHECK (status IN ('pending', 'sent', 'skipped', 'failed')),
  CONSTRAINT outbox_attempts_non_negative CHECK (attempts >= 0)
);

CREATE INDEX outbox_due_idx ON outbox (status, next_attempt_at);
