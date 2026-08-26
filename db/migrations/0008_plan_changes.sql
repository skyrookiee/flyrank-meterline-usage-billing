                                        
  
                                                                                         
                                                                                    
                                                                                      
                                                                           
  
                                                                                            
                                                    

CREATE TABLE plan_changes (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       uuid        NOT NULL REFERENCES tenants (id) ON DELETE RESTRICT,
  plan_from       text        NOT NULL,
  plan_to         text        NOT NULL,
  effective_at    timestamptz NOT NULL,
  period_start    timestamptz NOT NULL,
  period_end      timestamptz NOT NULL,
  recorded_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT plan_changes_period_valid CHECK (period_start < period_end),
  CONSTRAINT plan_changes_plans_differ CHECK (plan_from <> plan_to)
);

CREATE INDEX plan_changes_tenant_period_idx ON plan_changes (tenant_id, period_start);
