                                                                             
  
                                                                                         
                                                                                          
                                                                                         
                                                                                     
                                                               
  
                                                                                         
                                                                                         
                                            
  
                                                                                      
                                                                                      
                                       

CREATE TABLE usage_reservations (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         uuid NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
  idempotency_key   text NOT NULL,
  api_call_quantity bigint NOT NULL DEFAULT 0,
  ai_token_quantity bigint NOT NULL DEFAULT 0,
  cost_nano         bigint NOT NULL DEFAULT 0,
  period_start      timestamptz NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  expires_at        timestamptz NOT NULL,
  UNIQUE (tenant_id, idempotency_key)
);

CREATE INDEX usage_reservations_expiry_idx ON usage_reservations (expires_at);
CREATE INDEX usage_reservations_tenant_period_idx
  ON usage_reservations (tenant_id, period_start);
