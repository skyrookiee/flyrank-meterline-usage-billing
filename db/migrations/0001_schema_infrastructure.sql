                                                  
  
                                                                                         
                                                                                    
                                                

CREATE EXTENSION IF NOT EXISTS citext;

CREATE TABLE IF NOT EXISTS schema_migrations (
    version    text        PRIMARY KEY,
    ordinal    integer     NOT NULL,
    checksum   text        NOT NULL,
    outcome    text        NOT NULL,
    applied_at timestamptz NOT NULL DEFAULT now()
);

CREATE TYPE tenant_status AS ENUM ('active', 'suspended');
CREATE TYPE subscription_status AS ENUM ('active', 'past_due', 'canceled');
CREATE TYPE usage_dimension AS ENUM ('api_call', 'ai_token');
CREATE TYPE usage_type AS ENUM ('api_call', 'ai_token');
CREATE TYPE provider_event_outcome AS ENUM ('applied', 'duplicate', 'ignored', 'rejected');
CREATE TYPE job_status AS ENUM ('running', 'succeeded', 'failed');
CREATE TYPE issue_status AS ENUM ('open', 'resolved');
CREATE TYPE alert_severity AS ENUM ('info', 'warning', 'critical');
CREATE TYPE alert_status AS ENUM ('open', 'acknowledged', 'resolved');
