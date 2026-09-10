                                                            
  
                                                                                         
                                                                                         
                                                                               
  
                                                                                         
                                                                                        
                                               
  
                                                                                          
                                                                                           
                                                                                         
  
                                                                                       
                                                                                      
                                                                                        
                                                                                    
  
                                                                       
                                                                    

CREATE TABLE plan_overage_prices (
  plan_code text             NOT NULL REFERENCES plans (code) ON DELETE CASCADE,
  dimension usage_dimension NOT NULL,
  price_nano bigint          NOT NULL,
  PRIMARY KEY (plan_code, dimension),
  CONSTRAINT plan_overage_price_non_negative CHECK (price_nano >= 0)
);
