                                       
  
                                                                                           
                                                                                        
                                                                                            
                                  
  
                                                                                           
                                                                                  
  
                                                                                           
                                                                                     

ALTER TABLE users ADD COLUMN is_platform_admin boolean NOT NULL DEFAULT false;

ALTER TABLE audit_events DROP CONSTRAINT audit_events_actor_type_valid;

ALTER TABLE audit_events ADD CONSTRAINT audit_events_actor_type_valid CHECK (
  actor_type IN (
    'owner', 'member', 'service', 'api_key', 'provider', 'system', 'platform_admin'
  )
);
