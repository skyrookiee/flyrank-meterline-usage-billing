import { Controller, Delete, Get, Param, Post, Req, Body } from '@nestjs/common';
import type { Request } from 'express';
import { Described } from '../http/describe';
import { ServiceError } from '../errors/service-error';
import { currentRequestContext } from '../http/request-context';
import { principalOf } from './principal';
import { ApiKeyService } from './api-key-service';
import type { ApiKeySummary } from './api-key-service';
import type { IssuedApiKey } from './api-key-store';

   
                      
  
                                                                                        
                                                       
   
@Controller('v1/api-keys')
export class ApiKeyController {
  constructor(private readonly keys: ApiKeyService) {}

                                         
  @Described({
    summary: 'The keys the tenant calls with',
    description:
      'A key is shown once, at the moment it is made, and the store keeps only its digest.',
    tags: ['identity'],
    security: true,
    responses: { '200': 'The keys, without their digests.', '201': 'The key, shown once.' },
  })
  @Get()
  async list(@Req() request: Request): Promise<{ readonly items: readonly ApiKeySummary[] }> {
    const tenantId = principalOf(request).tenantId;
    return { items: await this.keys.list(tenantId) };
  }

     
                                     
    
                                                                                   
                                           
     
  @Described({
    summary: 'The keys the tenant calls with',
    description:
      'A key is shown once, at the moment it is made, and the store keeps only its digest.',
    tags: ['identity'],
    security: true,
    responses: { '200': 'The keys, without their digests.', '201': 'The key, shown once.' },
  })
  @Post()
  async create(@Req() request: Request, @Body() body: unknown): Promise<IssuedApiKey> {
    const principal = principalOf(request);
    if (principal.role !== 'owner') {
      throw new ServiceError('FORBIDDEN', 'Only an owner may make a key.');
    }

    const name = nameOf(body);
    const scopes = scopesOf(body);

    return this.keys.create(
      principal.tenantId,
      name,
      scopes,
      {
        type: 'owner',
        id: principal.userId,
      },
      currentRequestContext()?.requestId,
    );
  }

                                                       
  @Described({
    summary: 'Revokes a key',
    description: 'A revoked key answers exactly as a key that never existed.',
    tags: ['identity'],
    security: true,
    parameters: [
      { name: 'id', in: 'path', required: true, description: 'The identifier of the key.' },
    ],
    responses: { '200': 'The key was revoked.', '404': 'There is no such key.' },
  })
  @Delete(':id')
  async revoke(
    @Req() request: Request,
    @Param('id') id: string,
  ): Promise<{ readonly revoked: true }> {
    const principal = principalOf(request);
    if (principal.role !== 'owner') {
      throw new ServiceError('FORBIDDEN', 'Only an owner may revoke a key.');
    }

    await this.keys.revoke(
      principal.tenantId,
      id,
      { type: 'owner', id: principal.userId },
      currentRequestContext()?.requestId,
    );
    return { revoked: true };
  }
}

function nameOf(body: unknown): string {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
      fields: [{ field: 'name', reason: 'The name of the key is required.' }],
    });
  }
  const name = (body as { readonly name?: unknown })['name'];
  if (typeof name !== 'string') {
    throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
      fields: [{ field: 'name', reason: 'The name of the key is required.' }],
    });
  }
  return name;
}

                                                              
function scopesOf(body: unknown): readonly string[] {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return [];
  }
  const scopes = (body as { readonly scopes?: unknown })['scopes'];
  if (scopes === undefined) {
    return [];
  }
  if (!Array.isArray(scopes) || scopes.some((scope) => typeof scope !== 'string')) {
    throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
      fields: [{ field: 'scopes', reason: 'The scopes must be a list of names.' }],
    });
  }
  return scopes as string[];
}
