                                                                 
  
                                                                          
                                                                                
                                                                             
                                                         
  
                                                                            
                                                                      

CREATE TABLE plans (
  code                          text        PRIMARY KEY,
  name                          text        NOT NULL,
  monthly_api_call_limit        integer     NOT NULL,
  monthly_ai_token_limit        bigint      NOT NULL,
  monthly_cost_budget_nano      bigint      NOT NULL,
  api_call_price_nano           integer     NOT NULL,
  input_token_price_nano        integer     NOT NULL,
  cached_input_token_price_nano integer     NOT NULL,
  output_token_price_nano       integer     NOT NULL,
  pricing_version               text        NOT NULL,
  is_active                     boolean     NOT NULL DEFAULT true,
  created_at                    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT plans_api_limit_positive   CHECK (monthly_api_call_limit > 0),
  CONSTRAINT plans_token_limit_positive CHECK (monthly_ai_token_limit > 0),
  CONSTRAINT plans_budget_non_negative  CHECK (monthly_cost_budget_nano >= 0),
  CONSTRAINT plans_prices_non_negative  CHECK (
      api_call_price_nano >= 0 AND input_token_price_nano >= 0
      AND cached_input_token_price_nano >= 0 AND output_token_price_nano >= 0
  ),
  CONSTRAINT plans_cached_cheaper_than_fresh CHECK (
      cached_input_token_price_nano < input_token_price_nano
  )
);

CREATE TABLE subscriptions (
  id                       uuid                PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                uuid                NOT NULL UNIQUE REFERENCES tenants (id) ON DELETE RESTRICT,
  plan_code                text                NOT NULL REFERENCES plans (code) ON DELETE RESTRICT,
  status                   subscription_status NOT NULL DEFAULT 'active',
  provider                 text                NOT NULL DEFAULT 'stripe',
  provider_customer_id     text,
  provider_subscription_id text,
  current_period_start     timestamptz         NOT NULL,
  current_period_end       timestamptz         NOT NULL,
  cancel_at_period_end     boolean             NOT NULL DEFAULT false,
  created_at               timestamptz         NOT NULL DEFAULT now(),
  updated_at               timestamptz         NOT NULL DEFAULT now(),
  CONSTRAINT subscriptions_period_valid  CHECK (current_period_start < current_period_end),
  CONSTRAINT subscriptions_provider_valid CHECK (provider IN ('stripe'))
);

CREATE UNIQUE INDEX subscriptions_provider_subscription_id_key
  ON subscriptions (provider_subscription_id)
  WHERE provider_subscription_id IS NOT NULL;

CREATE TABLE usage_events (
  id                  uuid              PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           uuid              NOT NULL REFERENCES tenants (id) ON DELETE RESTRICT,
  idempotency_key     text              NOT NULL,
  request_fingerprint text              NOT NULL,
  usage_dimension     usage_dimension   NOT NULL,
  usage_type          usage_type        NOT NULL,
  quantity            bigint            NOT NULL,
  cost_nano           bigint            NOT NULL,
  period_start        timestamptz       NOT NULL,
  period_end          timestamptz       NOT NULL,
  usage_detail        jsonb,
  response_snapshot   jsonb             NOT NULL,
  provider            text              NOT NULL,
  provider_request_id text,
  pricing_version     text              NOT NULL,
  created_at          timestamptz       NOT NULL DEFAULT now(),
  CONSTRAINT usage_events_key_length CHECK (length(idempotency_key) BETWEEN 1 AND 255),
  CONSTRAINT usage_events_quantity_non_negative CHECK (quantity >= 0),
  CONSTRAINT usage_events_cost_non_negative CHECK (cost_nano >= 0),
  CONSTRAINT usage_events_period_valid CHECK (period_start < period_end),
  CONSTRAINT usage_events_token_detail_valid CHECK (
      usage_detail IS NULL OR (
        COALESCE((usage_detail ->> 'inputTokens')::bigint, 0) >= 0
        AND COALESCE((usage_detail ->> 'cachedInputTokens')::bigint, 0) >= 0
        AND COALESCE((usage_detail ->> 'cachedInputTokens')::bigint, 0)
            <= COALESCE((usage_detail ->> 'inputTokens')::bigint, 0)
        AND COALESCE((usage_detail ->> 'outputTokens')::bigint, 0) >= 0
        AND COALESCE((usage_detail ->> 'reasoningTokens')::bigint, 0) >= 0
        AND COALESCE((usage_detail ->> 'reasoningTokens')::bigint, 0)
            <= COALESCE((usage_detail ->> 'outputTokens')::bigint, 0)
      )
  )
);

                                                        
CREATE UNIQUE INDEX usage_events_tenant_idempotency_key
  ON usage_events (tenant_id, idempotency_key);

                                                                
CREATE INDEX usage_events_rollup_idx
  ON usage_events (tenant_id, usage_dimension, period_start);

                               
CREATE INDEX usage_events_listing_idx
  ON usage_events (tenant_id, created_at DESC, id DESC);

                       
CREATE INDEX usage_events_provider_request_idx
  ON usage_events (provider, provider_request_id)
  WHERE provider_request_id IS NOT NULL;

CREATE TABLE usage_rollups (
  id              uuid              PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       uuid              NOT NULL REFERENCES tenants (id) ON DELETE RESTRICT,
  period_start    timestamptz       NOT NULL,
  period_end      timestamptz       NOT NULL,
  usage_dimension usage_dimension   NOT NULL,
  quantity        bigint            NOT NULL,
  cost_nano       bigint            NOT NULL,
  computed_at     timestamptz       NOT NULL DEFAULT now(),
  CONSTRAINT usage_rollups_quantity_non_negative CHECK (quantity >= 0),
  CONSTRAINT usage_rollups_cost_non_negative CHECK (cost_nano >= 0),
  CONSTRAINT usage_rollups_period_valid CHECK (period_start < period_end)
);

CREATE UNIQUE INDEX usage_rollups_tenant_period_dimension
  ON usage_rollups (tenant_id, period_start, usage_dimension);
