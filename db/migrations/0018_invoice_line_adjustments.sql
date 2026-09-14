                                                                              
  
                                                                                          
                                                                                    
                                                                                      
                                                                 
  
                                                                                    
                                                                                      
                                                                                          
                                                                     
  
                                                                                           
                                                                                        
         

ALTER TABLE invoice_lines ADD COLUMN kind text NOT NULL DEFAULT 'event';

ALTER TABLE invoice_lines DROP CONSTRAINT invoice_lines_quantity_non_negative;
ALTER TABLE invoice_lines DROP CONSTRAINT invoice_lines_cost_non_negative;
ALTER TABLE invoice_lines DROP CONSTRAINT invoice_lines_one_per_event;

ALTER TABLE invoice_lines ADD CONSTRAINT invoice_lines_kind_valid
  CHECK (kind IN ('event', 'adjustment'));

ALTER TABLE invoice_lines ADD CONSTRAINT invoice_lines_amounts_hold CHECK (
  (kind = 'event' AND quantity >= 0 AND cost_nano >= 0 AND overage_nano >= 0)
  OR
  (kind = 'adjustment' AND overage_nano = 0
    AND NOT (quantity = 0 AND cost_nano = 0)
    AND ((quantity <= 0 AND cost_nano <= 0) OR (quantity >= 0 AND cost_nano >= 0)))
);

CREATE UNIQUE INDEX invoice_lines_one_line_per_event
  ON invoice_lines (invoice_id, event_id)
  WHERE kind = 'event';
