                                                   
  
                                                                                          
                                                                                        
                                                                                         
                                            
  
                                                                                           
                                                                                          
                                     

CREATE TABLE checkout_sessions (
  id                uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         uuid        NOT NULL REFERENCES tenants (id) ON DELETE RESTRICT,
  idempotency_key   text        NOT NULL,
  request_hash      text        NOT NULL,
  provider_session_id text      NOT NULL,
  checkout_url      text        NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  expires_at        timestamptz NOT NULL,
  CONSTRAINT checkout_sessions_key_length CHECK (length(idempotency_key) BETWEEN 1 AND 255),
  CONSTRAINT checkout_sessions_one_per_key UNIQUE (tenant_id, idempotency_key)
);

CREATE INDEX checkout_sessions_tenant_idx ON checkout_sessions (tenant_id, created_at DESC);
