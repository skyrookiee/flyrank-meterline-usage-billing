import { Controller, Get, Param, Post, Query, Req, Body } from '@nestjs/common';
import type { Request } from 'express';
import { ServiceError } from '../errors/service-error';
import { currentRequestContext } from '../http/request-context';
import { principalOf } from '../identity/principal';
import type { UsageEventItem, UsageEventPage } from './usage-listing';
import { UsageListing } from './usage-listing';
import { UsageCorrection } from './usage-correction';
import type { CorrectionAnswer } from './usage-correction';

   
                                 
  
                                                                                       
                                                                               
   
@Controller('v1/usage')
export class UsageEventsController {
  constructor(
    private readonly listing: UsageListing,
    private readonly correction: UsageCorrection,
  ) {}

  @Get('events')
  async events(
    @Req() request: Request,
    @Query() query: Record<string, unknown>,
  ): Promise<UsageEventPage> {
    return this.listing.page(principalOf(request).tenantId, {
      limit: query['limit'],
      cursor: query['cursor'],
    });
  }

     
                                  
    
                                                                                             
                                                                                               
                                                           
     
  @Get('events/:eventId')
  async event(@Req() request: Request, @Param('eventId') eventId: string): Promise<UsageEventItem> {
    return this.listing.one(principalOf(request).tenantId, eventId);
  }

     
                        
    
                                                                                            
                                                                                       
           
     
  @Post('events/:eventId/correct')
  async correct(
    @Req() request: Request,
    @Param('eventId') eventId: string,
    @Body() body: unknown,
  ): Promise<CorrectionAnswer> {
    const principal = principalOf(request);
    if (principal.role !== 'owner') {
      throw new ServiceError('FORBIDDEN', 'Only an owner may correct a recorded event.');
    }

    return this.correction.correct(principal.tenantId, {
      eventId,
      quantityDelta: deltaOf(body, 'quantityDelta'),
      costNanoDelta: deltaOf(body, 'costNanoDelta'),
      reason: reasonOf(body),
      actorId: principal.userId,
      requestId: currentRequestContext()?.requestId,
    });
  }
}

function deltaOf(body: unknown, field: string): number {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return 0;
  }
  const value = (body as { readonly [key: string]: unknown })[field];
  if (value === undefined) {
    return 0;
  }
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
      fields: [{ field, reason: 'The change must be a whole number.' }],
    });
  }
  return value;
}

function reasonOf(body: unknown): string {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
      fields: [{ field: 'reason', reason: 'The reason for the correction is required.' }],
    });
  }
  const reason = (body as { readonly reason?: unknown })['reason'];
  if (typeof reason !== 'string') {
    throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
      fields: [{ field: 'reason', reason: 'The reason for the correction is required.' }],
    });
  }
  return reason;
}
