                            
  
                                                                                       
                                                                    
  
                                                                                         
                                                                                       
                                                                                         
                                      
  
                                                                                           
                                                                                          
               
  
                                                                                         
                                                      

CREATE TABLE credit_notes (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   uuid        NOT NULL REFERENCES tenants (id) ON DELETE RESTRICT,
  invoice_id  uuid        NOT NULL REFERENCES invoices (id) ON DELETE RESTRICT,
  number      text        NOT NULL,
  amount_nano bigint      NOT NULL,
  currency    char(3)     NOT NULL DEFAULT 'USD',
  reason      text        NOT NULL,
  status      text        NOT NULL DEFAULT 'open',
  issued_at   timestamptz NOT NULL DEFAULT now(),
  created_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT credit_notes_amount_positive CHECK (amount_nano > 0),
  CONSTRAINT credit_notes_reason_not_blank CHECK (length(btrim(reason)) > 0),
  CONSTRAINT credit_notes_status_valid CHECK (status IN ('open', 'applied', 'void')),
  CONSTRAINT credit_notes_number_unique UNIQUE (number)
);

CREATE INDEX credit_notes_tenant_idx ON credit_notes (tenant_id, issued_at DESC);
CREATE INDEX credit_notes_invoice_idx ON credit_notes (invoice_id);
