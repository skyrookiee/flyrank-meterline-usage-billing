import type { ServiceConfiguration } from '../config/configuration';
import { costAiTokens, renderUsd } from '../costing/cost-engine';
import type { AiCost, AiTokenDetail } from '../costing/cost-engine';
import { ServiceError } from '../errors/service-error';
import type { MeteringCommand } from '../metering/metering-command';
import type { MeteringAnswer, WorkOutcome } from '../metering/metering-command';
import { DEFAULT_OUTPUT_TOKEN_BUDGET } from '../quota/admission';
import type { AiConcurrency } from './concurrency';
import { providerOutcome } from './failure-taxonomy';
import { assemblePrompt } from './prompt-policy';
import type { AiProviderPort, CompletionResponse, ProviderMessage } from './provider-port';
import { validateAnswer } from './response-validator';
import { reportedInputTokens } from './usage-report';
import type { CanonicalUsageReport } from './usage-report';

   
                          
  
                                                                                             
                                                                                            
                                                                                           
                                                                                            
  
                                                                                        
                                                                                           
                                                                                            
                                                                                            
        
   

export interface GenerateRequest {
  readonly tenantId: string;
  readonly idempotencyKey: string;
                                                             
  readonly requestFingerprint: string;
                                                                    
  readonly requestId: string;
                           
  readonly prompt: string;
}

export interface AiOutcome extends WorkOutcome {
                               
  readonly completion: CompletionResponse;
  readonly report: CanonicalUsageReport;
}

                                                                           
export interface QuoteAnswer {
  readonly plan: string;
  readonly estimated: {
    readonly inputTokens: number;
    readonly outputTokens: number;
    readonly costNano: number;
    readonly costUsd: string;
  };
  readonly admitted: boolean;
  readonly refusal: {
    readonly code: string;
    readonly message: string;
    readonly details: unknown;
  } | null;
}

export class GenerateAction {
  constructor(
    private readonly metering: MeteringCommand,
    private readonly provider: AiProviderPort,
    private readonly concurrency: AiConcurrency,
    private readonly configuration: ServiceConfiguration,
  ) {}

     
                                     
    
                                                                                             
                                                                                           
                                                                                            
                                                                                        
     
  async generate(request: GenerateRequest): Promise<MeteringAnswer> {
    const replayed = await this.metering.replay(
      request.tenantId,
      request.idempotencyKey,
      request.requestFingerprint,
    );
    if (replayed !== undefined) {
      return replayed;
    }

    const prompt = assemblePrompt(request.prompt, this.configuration.aiMaxPromptChars);
    if (!prompt.accepted) {
      throw new ServiceError('PROMPT_TOO_LONG', 'The prompt is longer than the service accepts.', {
        limit: this.configuration.aiMaxPromptChars,
      });
    }

    const ceiling = this.#outputCeiling();
    const reservedInputTokens = charactersOf(prompt.messages);
    const plan = await this.metering.planFor(request.tenantId);
    const reservedCostNano = costAiTokens(
      {
        inputTokens: reservedInputTokens,
        cachedInputTokens: 0,
        outputTokens: ceiling,
      },
      plan.prices,
    ).costNano;

    return this.metering.execute<AiOutcome, AiCost>({
      tenantId: request.tenantId,
      idempotencyKey: request.idempotencyKey,
      requestFingerprint: request.requestFingerprint,
      billable: {
        kind: 'ai_token',
        estimatedInputTokens: reservedInputTokens,
        reservedCostNano,
      },
      work: () => this.#call(request, prompt.messages),
      price: (prices, outcome, overage) => costAiTokens(tokensOf(outcome.report), prices, overage),
      answer: (parts) => this.#body(parts),
    });
  }

     
                                                             
    
                                                                                         
                                                                                          
                                          
     
  async quote(request: {
    readonly tenantId: string;
    readonly prompt: string;
  }): Promise<QuoteAnswer> {
    const prompt = assemblePrompt(request.prompt, this.configuration.aiMaxPromptChars);
    if (!prompt.accepted) {
      throw new ServiceError('PROMPT_TOO_LONG', 'The prompt is longer than the service accepts.', {
        limit: this.configuration.aiMaxPromptChars,
      });
    }

    const ceiling = this.#outputCeiling();
    const inputTokens = charactersOf(prompt.messages);
    const plan = await this.metering.planFor(request.tenantId);
    const cost = costAiTokens(
      { inputTokens, cachedInputTokens: 0, outputTokens: ceiling },
      plan.prices,
    );
    const billable = {
      kind: 'ai_token' as const,
      estimatedInputTokens: inputTokens,
      reservedCostNano: cost.costNano,
    };
    const decision = await this.metering.quote(request.tenantId, billable);

    return {
      plan: plan.code,
      estimated: {
        inputTokens,
        outputTokens: ceiling,
        costNano: cost.costNano,
        costUsd: renderUsd(cost.costNano),
      },
      admitted: decision.admitted,
      refusal: decision.admitted
        ? null
        : {
            code: decision.error.code,
            message: decision.error.message,
            details: decision.error.details ?? null,
          },
    };
  }

     
                                                            
    
                                                                                        
                                                                                            
                         
     
  async #call(request: GenerateRequest, messages: readonly ProviderMessage[]): Promise<AiOutcome> {
    return this.concurrency.run(request.tenantId, async () => {
      const outcome = await this.provider.complete({
        tenantId: request.tenantId,
        requestId: request.requestId,
        messages,
        maxOutputTokens: this.#outputCeiling(),
        reasoningEffort: this.#effort(),
        timeoutMs: this.configuration.aiTimeoutMs,
      });

      if (!outcome.ok) {
        throw providerError(outcome.failure);
      }

      const answer = validateAnswer(outcome.response, this.#outputCeiling());
      if (!answer.accepted) {
        throw new ServiceError(
          'PROVIDER_ERROR',
          'The provider answered with something the service cannot use.',
          { reason: answer.reason },
        );
      }

      const report = answer.response.usage;
      if (report === null) {
        throw new ServiceError(
          'PROVIDER_ERROR',
          'The provider sent no usable usage report, so the answer cannot be priced.',
        );
      }

      return {
        quantity: reportedInputTokens(report) + report.outputTokens,
        detail: tokenDetailOf(report),
        provider: providerName(this.configuration),
        providerRequestId: answer.response.providerRequestId,
        completion: answer.response,
        report,
      };
    });
  }

  #body(parts: {
    readonly usageEvent: Record<string, unknown>;
    readonly outcome: AiOutcome;
    readonly cost: AiCost;
  }): Record<string, unknown> {
    const { completion, report } = parts.outcome;

    return {
      completion: {
        content: completion.content,
        reasoningContent: completion.reasoningContent,
        finishReason: completion.finishReason,
        model: completion.model,
        providerRequestId: completion.providerRequestId,
      },
      usage: {
        inputTokens: reportedInputTokens(report),
        cachedInputTokens: report.cachedInputTokens,
        outputTokens: report.outputTokens,
        ...(report.reasoningTokens === null ? {} : { reasoningTokens: report.reasoningTokens }),
        reasoningReported: report.reasoningReported,
      },
      cost: {
        costNano: parts.cost.costNano,
        costUsd: renderUsd(parts.cost.costNano),
        breakdown: parts.cost.breakdown,
      },
      usageEvent: parts.usageEvent,
    };
  }

                                                
  #outputCeiling(): number {
    return this.configuration.maxOutputTokens ?? DEFAULT_OUTPUT_TOKEN_BUDGET;
  }

  #effort(): string {
    return this.configuration.openaiReasoningEffort ?? 'medium';
  }
}

   
                                                 
  
                                                                                          
                                                                                         
                                                           
   
export function providerName(configuration: ServiceConfiguration): string {
  if (configuration.aiMode === 'simulate') {
    return 'simulated';
  }

  const base = configuration.openaiBaseUrl;
  if (base === undefined) {
    return 'unconfigured';
  }
  try {
    return new URL(base).host;
  } catch {
    return 'unconfigured';
  }
}

                                                
function providerError(failure: {
  readonly kind: 'timeout' | 'unavailable' | 'error';
  readonly message: string;
  readonly providerStatus?: number;
}): ServiceError {
  const outcome = providerOutcome(failure.kind, failure.providerStatus ?? null);
  return new ServiceError(outcome.code, failure.message, {
    cause: failure.kind,
    ...(failure.providerStatus === undefined ? {} : { providerStatus: failure.providerStatus }),
  });
}

function tokensOf(report: CanonicalUsageReport): AiTokenDetail {
  return {
    inputTokens: reportedInputTokens(report),
    cachedInputTokens: report.cachedInputTokens,
    outputTokens: report.outputTokens,
    ...(report.reasoningTokens === null ? {} : { reasoningTokens: report.reasoningTokens }),
  };
}

function tokenDetailOf(report: CanonicalUsageReport): Record<string, unknown> {
  return {
    ...tokensOf(report),
    reasoningReported: report.reasoningReported,
  };
}

   
                                          
  
                                                                                             
                                                                                     
   
function charactersOf(messages: readonly ProviderMessage[]): number {
  return messages.reduce((total, message) => total + message.content.length, 0);
}
