   
                                              
  
                                                                                      
                                                     
   

import { join } from 'node:path';

   
                                                                     
  
                                                                                          
                                                                                             
                                                     
   

export const MIGRATIONS = join(__dirname, '..', '..', 'db', 'migrations');

export const TENANTS_COLUMNS = [
  { name: 'id', type: 'uuid', nullable: 'NO', default: 'gen_random_uuid' },
  { name: 'name', type: 'text', nullable: 'NO', default: null },
  { name: 'slug', type: 'text', nullable: 'NO', default: null },
  { name: 'status', type: 'tenant_status', nullable: 'NO', default: 'active' },
  { name: 'created_at', type: 'timestamptz', nullable: 'NO', default: 'now' },
  { name: 'updated_at', type: 'timestamptz', nullable: 'NO', default: 'now' },
  { name: 'billing_email', type: 'text', nullable: 'YES', default: null },
  { name: 'billing_name', type: 'text', nullable: 'YES', default: null },
  { name: 'billing_address', type: 'jsonb', nullable: 'YES', default: null },
  { name: 'tax_id', type: 'text', nullable: 'YES', default: null },
];

export const USERS_COLUMNS = [
  { name: 'id', type: 'uuid', nullable: 'NO', default: 'gen_random_uuid' },
  { name: 'tenant_id', type: 'uuid', nullable: 'NO', default: null },
  { name: 'email', type: 'citext', nullable: 'NO', default: null },
  { name: 'password_hash', type: 'text', nullable: 'NO', default: null },
  { name: 'role', type: 'text', nullable: 'NO', default: 'owner' },
  { name: 'created_at', type: 'timestamptz', nullable: 'NO', default: 'now' },
  { name: 'updated_at', type: 'timestamptz', nullable: 'NO', default: 'now' },
  { name: 'is_platform_admin', type: 'bool', nullable: 'NO', default: 'false' },
];

export interface Refusal {
  readonly code: string;
  readonly constraint: string | undefined;
  readonly message: string;
}

                                                               
