                                      
  
                                                                                
                                                                                    
                                                                                    
                             
  
                                                                                          
                                                                                    
                                                                                     
                                                                               

CREATE TABLE audit_events (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   uuid        REFERENCES tenants (id) ON DELETE SET NULL,
  actor_type  text        NOT NULL,
  actor_id    text,
  action      text        NOT NULL,
  target_type text        NOT NULL,
  target_id   text,
  before      jsonb,
  after       jsonb,
  request_id  text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT audit_events_actor_type_valid CHECK (
    actor_type IN ('owner', 'member', 'service', 'api_key', 'provider', 'system')
  )
);

CREATE INDEX audit_events_tenant_idx ON audit_events (tenant_id, created_at DESC);
CREATE INDEX audit_events_action_idx ON audit_events (action, created_at DESC);
