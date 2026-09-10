                                                         
  
                                                                                        
                                                                                      
                                                                             
  
                                                                                        
                                                                                     
                                                        
  
                                                                                         
                                                         

CREATE TABLE api_keys (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id    uuid        NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
  name         text        NOT NULL,
  prefix       text        NOT NULL,
  key_hash     text        NOT NULL,
  scopes       text[]      NOT NULL DEFAULT '{}',
  last_used_at timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  revoked_at   timestamptz,
  CONSTRAINT api_keys_name_not_blank CHECK (length(btrim(name)) > 0),
  CONSTRAINT api_keys_prefix_unique  UNIQUE (prefix)
);

CREATE INDEX api_keys_tenant_idx ON api_keys (tenant_id, created_at DESC);
CREATE INDEX api_keys_hash_idx ON api_keys (key_hash);
