                                               
  
                                                                                     
                                                                                     
  
                                                                                        
                                                                                     
                                                                                        
                                                               
  
                                                                                         
                                                                                       
                                                                                         
                                                       
  
                                                                                      
                                                                                      
                                                                  

CREATE TABLE usage_adjustments (
  id               uuid              PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id        uuid              NOT NULL REFERENCES tenants (id) ON DELETE RESTRICT,
  event_id         uuid              NOT NULL REFERENCES usage_events (id) ON DELETE CASCADE,
  dimension        usage_dimension   NOT NULL,
  period_start     timestamptz       NOT NULL,
  quantity_delta   bigint            NOT NULL DEFAULT 0,
  cost_nano_delta  bigint            NOT NULL DEFAULT 0,
  reason           text              NOT NULL,
  actor_id         uuid              REFERENCES users (id) ON DELETE SET NULL,
  created_at       timestamptz       NOT NULL DEFAULT now(),
  CONSTRAINT usage_adjustments_reason_not_blank CHECK (length(btrim(reason)) > 0),
  CONSTRAINT usage_adjustments_not_empty CHECK (
    quantity_delta <> 0 OR cost_nano_delta <> 0
  )
);

CREATE INDEX usage_adjustments_tenant_idx ON usage_adjustments (tenant_id, created_at DESC);
CREATE INDEX usage_adjustments_event_idx ON usage_adjustments (event_id);
CREATE INDEX usage_adjustments_period_idx ON usage_adjustments (tenant_id, period_start);
