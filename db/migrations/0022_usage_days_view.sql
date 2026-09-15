                                         
  
                                                                                         
                                                                                     
                                       
  
                                                                                     
                                                                                        
                                                                  
  
                                                                                       
                                                                                    
                                                                                       
                             

CREATE VIEW usage_days AS
SELECT tenant_id,
       period_start,
       date_trunc('day', created_at) AS day,
       usage_dimension,
       quantity,
       cost_nano
  FROM usage_events
UNION ALL
SELECT a.tenant_id,
       a.period_start,
       date_trunc('day', e.created_at) AS day,
       a.dimension AS usage_dimension,
       a.quantity_delta AS quantity,
       a.cost_nano_delta AS cost_nano
  FROM usage_adjustments a
  JOIN usage_events e ON e.id = a.event_id;
