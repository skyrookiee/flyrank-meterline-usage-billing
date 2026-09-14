import { ServiceError } from '../errors/service-error';
import type { AuditStore } from '../operations/audit-store';
import type { UsageAdjustment, UsageAdjustments } from './usage-adjustments';

   
                                      
  
                                                                                       
                                                                                         
                                                 
  
                                                                                            
                                                                          
   

export interface CorrectionAnswer {
  readonly id: string;
  readonly eventId: string;
  readonly dimension: string;
                                            
  readonly quantityDelta: number;
                                                      
  readonly costNanoDelta: number;
  readonly reason: string;
  readonly createdAt: string;
}

export interface CorrectionAsked {
  readonly eventId: string;
                                            
  readonly quantityDelta: number;
                                                      
  readonly costNanoDelta: number;
  readonly reason: string;
  readonly actorId: string;
  readonly requestId?: string | undefined;
}

export class UsageCorrection {
  constructor(
    private readonly adjustments: UsageAdjustments,
    private readonly audit?: AuditStore,
  ) {}

     
                            
    
                                                                                         
                                                                                            
                                                                         
     
  async correct(tenantId: string, asked: CorrectionAsked): Promise<CorrectionAnswer> {
    const reason = asked.reason.trim();
    if (reason === '') {
      throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
        fields: [{ field: 'reason', reason: 'The reason for the correction is required.' }],
      });
    }
    if (reason.length > 500) {
      throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
        fields: [{ field: 'reason', reason: 'The reason for the correction is too long.' }],
      });
    }
    if (asked.quantityDelta === 0 && asked.costNanoDelta === 0) {
      throw new ServiceError('VALIDATION_ERROR', 'The request failed validation.', {
        fields: [
          {
            field: 'quantityDelta',
            reason: 'A correction must change the quantity, the money, or both.',
          },
        ],
      });
    }

    const recorded = await this.adjustments.record(tenantId, {
      eventId: asked.eventId,
      quantityDelta: asked.quantityDelta,
      costNanoDelta: asked.costNanoDelta,
      reason,
      actorId: asked.actorId,
    });

    if (recorded === undefined) {
      throw new ServiceError('NOT_FOUND', 'The event was not found.');
    }

    await this.audit?.record({
      tenantId,
      actorType: 'owner',
      actorId: asked.actorId,
      action: 'usage.corrected',
      targetType: 'usage_event',
      targetId: recorded.eventId,
      after: {
        correctionId: recorded.id,
        quantityDelta: recorded.quantityDelta,
        costNanoDelta: recorded.costNanoDelta,
        reason: recorded.reason,
      },
      requestId: asked.requestId ?? null,
    });

    return answerOf(recorded);
  }
}

function answerOf(correction: UsageAdjustment): CorrectionAnswer {
  return {
    id: correction.id,
    eventId: correction.eventId,
    dimension: correction.dimension,
    quantityDelta: correction.quantityDelta,
    costNanoDelta: correction.costNanoDelta,
    reason: correction.reason,
    createdAt: correction.createdAt.toISOString(),
  };
}
