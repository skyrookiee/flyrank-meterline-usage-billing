import { Body, Controller, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ServiceError } from '../errors/service-error';
import { currentRequestContext } from '../http/request-context';
import { principalOf } from '../identity/principal';
import { GenerateAction } from './generate-action';
import { validateGeneratePayload } from './generate-payload';

   
                                  
  
                                                                                           
                                                                                            
                                                                                         
                                    
  
                                                                                          
                                                              
   
@Controller('v1/generate')
export class GenerateController {
  constructor(private readonly action: GenerateAction) {}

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
