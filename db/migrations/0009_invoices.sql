                                                                       
  
                                                                                          
                                                                                          
                                                                                          
                               
  
                                                                                        
                                                                                          
                                                                     
  
                                                                                         
                                                                                      

CREATE TYPE invoice_status AS ENUM ('draft', 'open', 'paid', 'void');

                                                                                       
                                                              
ALTER TABLE tenants
  ADD COLUMN billing_email text,
  ADD COLUMN billing_name text,
  ADD COLUMN billing_address jsonb,
  ADD COLUMN tax_id text;

CREATE TABLE invoices (
  id                  uuid                PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid                NOT NULL REFERENCES tenants (id) ON DELETE RESTRICT,
  number              text                NOT NULL,
  period_start        timestamptz         NOT NULL,
  period_end          timestamptz         NOT NULL,
  status              invoice_status      NOT NULL DEFAULT 'draft',
  currency            char(3)             NOT NULL DEFAULT 'USD',
  plan_code           text                NOT NULL REFERENCES plans (code) ON DELETE RESTRICT,
  pricing_version     text                NOT NULL,
  subtotal_nano       bigint              NOT NULL,
  overage_nano        bigint              NOT NULL DEFAULT 0,
  tax_nano            bigint              NOT NULL DEFAULT 0,
  total_nano          bigint              NOT NULL,
  line_count          integer             NOT NULL,
  issued_at           timestamptz         NOT NULL DEFAULT now(),
  due_at              timestamptz         NOT NULL,
  finalized_at        timestamptz,
  paid_at             timestamptz,
  voided_at           timestamptz,
  void_reason         text,
  pdf_sha256          char(64),
  created_at          timestamptz         NOT NULL DEFAULT now(),
  updated_at          timestamptz         NOT NULL DEFAULT now(),
  CONSTRAINT invoices_period_valid   CHECK (period_start < period_end),
  CONSTRAINT invoices_totals_valid   CHECK (
    subtotal_nano >= 0 AND overage_nano >= 0 AND tax_nano >= 0 AND total_nano >= 0
  ),
  CONSTRAINT invoices_line_count     CHECK (line_count >= 0),
  CONSTRAINT invoices_total_is_sum   CHECK (
    total_nano = subtotal_nano + overage_nano + tax_nano
  ),
  CONSTRAINT invoices_one_per_period UNIQUE (tenant_id, period_start),
  CONSTRAINT invoices_number_unique  UNIQUE (number)
);

CREATE INDEX invoices_tenant_period_idx ON invoices (tenant_id, period_start DESC);
CREATE INDEX invoices_status_idx ON invoices (status, period_start DESC);

                                                                                         
                                                                                       
                                                      
CREATE TABLE invoice_lines (
  id              uuid                PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id      uuid                NOT NULL REFERENCES invoices (id) ON DELETE CASCADE,
  event_id        uuid                NOT NULL,
  occurred_at     timestamptz         NOT NULL,
  dimension       usage_dimension     NOT NULL,
  usage_type      usage_type          NOT NULL,
  quantity        bigint              NOT NULL,
  unit_price_nano bigint              NOT NULL,
  cost_nano       bigint              NOT NULL,
  overage_nano    bigint              NOT NULL DEFAULT 0,
  breakdown       jsonb,
  description     text                NOT NULL,
  pricing_version text                NOT NULL,
  created_at      timestamptz         NOT NULL DEFAULT now(),
  CONSTRAINT invoice_lines_quantity_non_negative CHECK (quantity >= 0),
  CONSTRAINT invoice_lines_cost_non_negative    CHECK (cost_nano >= 0),
  CONSTRAINT invoice_lines_overage_non_negative CHECK (overage_nano >= 0),
  CONSTRAINT invoice_lines_one_per_event UNIQUE (invoice_id, event_id)
);

CREATE INDEX invoice_lines_invoice_idx ON invoice_lines (invoice_id, occurred_at, id);

                                                                                         
                                                                                          
                        
CREATE TABLE invoice_counters (
  tenant_id    uuid        NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
  period_start timestamptz NOT NULL,
  next_seq     integer     NOT NULL DEFAULT 1,
  PRIMARY KEY (tenant_id, period_start)
);
