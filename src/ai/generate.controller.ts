import { Body, Controller, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Described } from '../http/describe';
import { ServiceError } from '../errors/service-error';
import { currentRequestContext } from '../http/request-context';
import { principalOf } from '../identity/principal';
import { GenerateAction } from './generate-action';
import type { QuoteAnswer } from './generate-action';
import { validateGeneratePayload } from './generate-payload';

   
                                  
  
                                                                                           
                                                                                            
                                                                                         
                                    
  
                                                                                          
                                                              
   
@Controller('v1/generate')
export class GenerateController {
  constructor(private readonly action: GenerateAction) {}

     
                                               
    
                                                                                         
                                                                                         
                         
     
  @Described({
    summary: 'Prices an AI request without billing it',
    description:
      'The same prompt policy, reservation arithmetic and admission rule as a real call, with no event, no provider call and no key.',
    tags: ['metering'],
    security: true,
    body: { required: true, description: 'The prompt.' },
    responses: {
      '200': 'The estimated counts and cost, and whether the request would be admitted.',
    },
  })
  @Post('quote')
  @HttpCode(HttpStatus.OK)
  async quote(@Req() request: Request, @Body() body: unknown): Promise<QuoteAnswer> {
    const validation = validateGeneratePayload(body);
    if (!validation.ok) {
      throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
        fields: validation.problems,
      });
    }

    return this.action.quote({
      tenantId: principalOf(request).tenantId,
      prompt: validation.value.prompt,
    });
  }

  @Described({
    summary: 'Bills one AI request',
    description:
      'The counts the provider reports are priced by category: the cached input is cheaper, and the reasoning tokens are priced once, inside the output count.',
    tags: ['metering'],
    security: true,
    body: { required: true, description: 'The prompt.' },
    responses: {
      '201': 'The completion, the counts and the cost.',
      '402': 'The cost budget would not allow it.',
      '502': 'The provider could not answer.',
    },
  })
  @Post()
  async generate(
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
    const requestId = context?.requestId;
    if (requestId === undefined) {
      throw new ServiceError('INTERNAL_ERROR', 'The request could not be read.');
    }

    const validation = validateGeneratePayload(body);
    if (!validation.ok) {
      throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
        fields: validation.problems,
      });
    }

    const answer = await this.action.generate({
      tenantId: principal.tenantId,
      idempotencyKey: key,
      requestFingerprint: fingerprint,
      requestId,
      prompt: validation.value.prompt,
    });

    response.status(answer.status).type('application/json').send(answer.body);
  }
}
