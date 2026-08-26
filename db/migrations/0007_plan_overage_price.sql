                                             
  
                                                                                              
                                                                                             
                                                                                            
                   
  
                                                                                           
                       

ALTER TABLE plans
  ADD COLUMN overage_price_nano bigint;

ALTER TABLE plans
  ADD CONSTRAINT plans_overage_price_non_negative CHECK (
      overage_price_nano IS NULL OR overage_price_nano >= 0
  );
