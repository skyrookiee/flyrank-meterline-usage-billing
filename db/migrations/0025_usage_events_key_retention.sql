                                                      
  
                                                                                      
                                                                                         
                                                                                        
                                                   
  
                                                                                     

CREATE INDEX usage_events_key_retention_idx
  ON usage_events (created_at)
  WHERE idempotency_key IS NOT NULL;
