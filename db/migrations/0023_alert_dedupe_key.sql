                                           
  
                                                                                           
                                                                                         
                                                                                       
  
                                                                                       
                                                                                     

ALTER TABLE alerts ADD COLUMN dedupe_key text;

CREATE UNIQUE INDEX alerts_dedupe_once
  ON alerts (tenant_id, dedupe_key)
  WHERE dedupe_key IS NOT NULL;

UPDATE alerts
   SET dedupe_key = 'quota_threshold:' || usage_dimension::text || ':' || threshold_percent::text || ':' || period_start::text
 WHERE alert_type = 'quota_threshold'
   AND usage_dimension IS NOT NULL
   AND threshold_percent IS NOT NULL
   AND period_start IS NOT NULL;
