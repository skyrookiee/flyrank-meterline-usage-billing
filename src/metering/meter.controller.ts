import { Body, Controller, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Described } from '../http/describe';
import { costApiCalls } from '../costing/cost-engine';
import { ServiceError } from '../errors/service-error';
import { currentRequestContext } from '../http/request-context';
import { principalOf } from '../identity/principal';
import { validateMeterPayload } from './meter-payload';
import { MeteringCommand } from './metering-command';

   
                           
  
                                                                                               
                                                                                           
                                                                                                
                                    
  
                                                                                          
                                               
  
                                                                                                
                                                                                           
   
@Controller('v1/meter')
export class MeterController {
  constructor(private readonly metering: MeteringCommand) {}

  @Described({
    summary: 'Bills one billable action',
    description:
      "The same key sent twice records exactly one event, and the second answer mirrors the first. The tenant's subscription row is held for the transaction, so two requests cannot both act on the same number.",
    tags: ['metering'],
    security: true,
    body: { required: false, description: 'The metadata of the action, if it carries any.' },
    responses: {
      '201': 'The event and the position of the tenant.',
      '400': 'The key is missing or unusable.',
      '402': 'The plan does not allow the request; the body names the plan that would.',
      '429': 'The allowance is spent; the body carries the seconds to wait.',
    },
  })
  @Post()
  async meter(
    @Req() request: Request,
    @Res() response: Response,
    @Body() body: unknown,
  ): Promise<void> {
    const principal = principalOf(request);
    const context = currentRequestContext();

    const key = context?.idempotencyKey;
    if (key === undefined) {
      throw new ServiceError('MISSING_IDEMPOTENCY_KEY', 'The idempotency key is required.');
    }
    const fingerprint = context?.fingerprint;
    if (fingerprint === undefined) {
      throw new ServiceError('INTERNAL_ERROR', 'The request could not be read.');
    }

    const validation = validateMeterPayload(body);
    if (!validation.ok) {
      throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
        fields: validation.problems,
      });
    }

    const answer = await this.metering.execute({
      tenantId: principal.tenantId,
      idempotencyKey: key,
      requestFingerprint: fingerprint,
      billable: { kind: 'api_call' },
      work: () =>
        Promise.resolve({
          quantity: 1,
          detail: validation.value.metadata,
          provider: 'internal',
          providerRequestId: null,
        }),
      price: (prices, outcome, overage) => costApiCalls(outcome.quantity, prices, overage),
      answer: (parts) => ({
        usageEvent: parts.usageEvent,
        usage: {
          apiCall: parts.usage.apiCall,
          aiToken: parts.usage.aiToken,
        },
      }),
    });

    response.status(answer.status).type('application/json').send(answer.body);
  }
}
