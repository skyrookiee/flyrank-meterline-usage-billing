                                                                                     
  
                                                                                     
                                                                                        
                                                                                            
                                                                        
  
                                                                                           
                                                                                           
                                                   
  
                                                                                          
                                                                                         
                                   

CREATE TABLE invoice_counters_carried (
  period_start timestamptz NOT NULL PRIMARY KEY,
  next_seq     integer     NOT NULL DEFAULT 1
);

INSERT INTO invoice_counters_carried (period_start, next_seq)
SELECT period_start, max(next_seq) FROM invoice_counters GROUP BY period_start;

DROP TABLE invoice_counters;

ALTER TABLE invoice_counters_carried RENAME TO invoice_counters;
