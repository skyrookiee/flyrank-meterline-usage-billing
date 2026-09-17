import { Controller, Get, Param, Post, Query, Req, Body } from '@nestjs/common';
import type { Request } from 'express';
import { Described } from '../http/describe';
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

  @Described({
    summary: 'The caller own events, newest first',
    description: 'One bounded page at a time, with a cursor.',
    tags: ['reporting'],
    security: true,
    parameters: [
      { name: 'limit', in: 'query', required: false, description: 'How many rows the page holds.' },
      {
        name: 'cursor',
        in: 'query',
        required: false,
        description: 'The cursor of the page that follows.',
      },
    ],
    responses: { '200': 'One page of events.' },
  })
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

     
                                  
    
                                                                                             
                                                                                               
                                                           
     
  @Described({
    summary: 'One event',
    description:
      'Another tenant event answers 404, because a refusal that said it existed would disclose it.',
    tags: ['reporting'],
    security: true,
    parameters: [
      { name: 'eventId', in: 'path', required: true, description: 'The identifier of the event.' },
    ],
    responses: { '200': 'The event.', '404': 'There is no such event.' },
  })
  @Get('events/:eventId')
  async event(@Req() request: Request, @Param('eventId') eventId: string): Promise<UsageEventItem> {
    return this.listing.one(principalOf(request).tenantId, eventId);
  }

     
                        
    
                                                                                            
                                                                                       
           
     
  @Described({
    summary: 'Corrects one recorded event',
    description:
      'The event is never changed: the correction is a second record about it, and the figures of the period are the sum of the two. Only an owner may make one, because it moves money.',
    tags: ['metering'],
    security: true,
    parameters: [
      { name: 'eventId', in: 'path', required: true, description: 'The identifier of the event.' },
    ],
    body: { required: true, description: 'How much was wrong, and why.' },
    responses: {
      '201': 'The correction.',
      '400': 'The correction changes nothing, or it has no reason.',
      '403': 'The caller is not an owner.',
      '404': 'There is no such event.',
    },
  })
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
