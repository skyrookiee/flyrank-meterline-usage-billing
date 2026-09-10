                                                                                         
  
                                                                                         
                                                                                          
                                                                                         
                               
  
                                                                                        
                                                                                       
                                                                                   
                                                                                     
                                                                         
  
                                                                                      
                                                                  

ALTER TYPE provider_event_outcome ADD VALUE IF NOT EXISTS 'stale';

ALTER TABLE provider_events
  ADD COLUMN provider_created_at timestamptz,
  ADD COLUMN attempts integer NOT NULL DEFAULT 1,
  ADD COLUMN last_error text,
  ADD COLUMN dead_lettered_at timestamptz;

ALTER TABLE subscriptions
  ADD COLUMN last_provider_event_at timestamptz,
  ADD COLUMN last_provider_event_id text;

CREATE INDEX provider_events_pending_idx ON provider_events (provider, attempts)
  WHERE outcome = 'rejected' AND dead_lettered_at IS NULL;
