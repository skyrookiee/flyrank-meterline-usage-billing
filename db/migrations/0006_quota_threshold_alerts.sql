                                           
  
                                                                                             
                                                                                     
                                                                                         
                                                                                             
  
                                                                                 
  
                                                                                              
                                                                    

ALTER TABLE alerts
  ADD COLUMN usage_dimension usage_dimension,
  ADD COLUMN threshold_percent integer,
  ADD COLUMN used_quantity bigint,
  ADD COLUMN limit_quantity bigint,
  ADD COLUMN period_start timestamptz,
  ADD COLUMN period_end timestamptz;

CREATE UNIQUE INDEX alerts_quota_threshold_once
  ON alerts (tenant_id, usage_dimension, threshold_percent, period_start)
  WHERE alert_type = 'quota_threshold';
