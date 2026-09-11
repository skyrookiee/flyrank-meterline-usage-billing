import { ServiceError } from '../errors/service-error';
import type { AuditStore } from '../operations/audit-store';
import type { ApiKeyStore } from './api-key-store';
import type { ApiKeyRow, IssuedApiKey } from './api-key-store';
import { digestOf } from './api-key-store';

   
                            
  
                                                                                      
                                                                                 
   
export class ApiKeyService {
  constructor(
    private readonly store: ApiKeyStore,
    private readonly audit?: AuditStore,
  ) {}

  async create(
    tenantId: string,
    name: string,
    scopes: readonly string[],
    actor?: { readonly type: 'owner' | 'member' | 'service'; readonly id?: string },
    requestId?: string,
  ): Promise<IssuedApiKey> {
    const trimmed = name.trim();
    if (trimmed === '') {
      throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
        fields: [{ field: 'name', reason: 'The name of the key is required.' }],
      });
    }
    if (trimmed.length > 120) {
      throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
        fields: [{ field: 'name', reason: 'The name of the key is too long.' }],
      });
    }

    const issued = await this.store.create(tenantId, trimmed, scopes);

    await this.audit?.record({
      tenantId,
      actorType: actor?.type ?? 'owner',
      actorId: actor?.id ?? null,
      action: 'api_key.created',
      targetType: 'api_key',
      targetId: issued.prefix,
      after: { name: trimmed, scopes: [...scopes] },
      requestId: requestId ?? null,
    });

    return issued;
  }

                                                                
  async list(tenantId: string): Promise<readonly ApiKeySummary[]> {
    const keys = await this.store.list(tenantId);

    return keys.map((key) => ({
      id: key.id,
      name: key.name,
      prefix: key.prefix,
      scopes: key.scopes,
      lastUsedAt: key.lastUsedAt,
      createdAt: key.createdAt,
      revokedAt: key.revokedAt,
    }));
  }

                                          
  async revoke(
    tenantId: string,
    id: string,
    actor?: { readonly type: 'owner' | 'member' | 'service'; readonly id?: string },
    requestId?: string,
  ): Promise<void> {
    const revoked = await this.store.revoke(tenantId, id);
    if (!revoked) {
      throw new ServiceError('NOT_FOUND', 'The key was not found.');
    }

    await this.audit?.record({
      tenantId,
      actorType: actor?.type ?? 'owner',
      actorId: actor?.id ?? null,
      action: 'api_key.revoked',
      targetType: 'api_key',
      targetId: id,
      requestId: requestId ?? null,
    });
  }

                                                                        
  async resolve(credential: string): Promise<ApiKeyRow | undefined> {
    const key = await this.store.findByDigest(digestOf(credential));
    if (key === undefined || key.revokedAt !== null) {
      return undefined;
    }
    await this.store.touch(key.id);
    return key;
  }
}

export interface ApiKeySummary {
  readonly id: string;
  readonly name: string;
  readonly prefix: string;
  readonly scopes: readonly string[];
  readonly lastUsedAt: Date | null;
  readonly createdAt: Date;
  readonly revokedAt: Date | null;
}
