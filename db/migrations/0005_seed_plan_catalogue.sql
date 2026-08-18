                                    
  
                                                                                                
                                                                                                  
                                                                                            
                                                                                         
  
                                                                                               
                                                                                              
                                                                                            
                                                                                              
                                   
  
                                                                                                 
                                                    

INSERT INTO plans (
  code,
  name,
  monthly_api_call_limit,
  monthly_ai_token_limit,
  monthly_cost_budget_nano,
  api_call_price_nano,
  input_token_price_nano,
  cached_input_token_price_nano,
  output_token_price_nano,
  pricing_version
)
VALUES
  ('free', 'Free', 1000, 100000, 500000000, 2000000, 300, 30, 1500, 'v1'),
  ('pro', 'Pro', 50000, 5000000, 2000000000, 1000000, 300, 30, 1500, 'v1');
