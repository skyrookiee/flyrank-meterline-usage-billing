                                                   
  
                                                                                      
                                                                                       
                                                        
  
                                                                                       
                                                                               

CREATE INDEX usage_events_period_idx ON usage_events (period_end);
CREATE INDEX provider_events_received_idx ON provider_events (received_at);
CREATE INDEX job_runs_started_idx ON job_runs (started_at);
CREATE INDEX alerts_created_idx ON alerts (created_at);
CREATE INDEX checkout_sessions_created_idx ON checkout_sessions (created_at);
