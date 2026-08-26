import { normaliseUsage } from '../ai/usage-normaliser';
import { ProviderAdapter } from '../ai/provider-adapter';
import type { CompletionRequest } from '../ai/provider-port';
import { validateConfiguration } from '../config/validate';

   
                           
  
                                                                                               
                                                                                               
                                                                        
  
                                                                                            
        
  
                       
  
                                                                                          
                             
   

async function main(): Promise<number> {
  const validation = validateConfiguration(process.env);
  if (!validation.ok) {
    process.stderr.write('The configuration is not usable, so the provider cannot be reached.\n');
    for (const problem of validation.problems) {
      process.stderr.write(`  ${problem.variable}: ${problem.reason}\n`);
    }
    return 1;
  }

  const configuration = validation.config;
  if (configuration.openaiBaseUrl === undefined || configuration.openaiApiKey === undefined) {
    process.stderr.write('The provider is not configured, so there is nothing to ask.\n');
    return 1;
  }

  const adapter = new ProviderAdapter(configuration, (section, surface) => {
    const outcome = normaliseUsage(section, surface);
    return outcome.accepted ? outcome.report : null;
  });

  const request: CompletionRequest = {
    tenantId: 'live-check',
    requestId: 'live-check',
    messages: [
      { role: 'system', content: 'Answer with one word.' },
      { role: 'user', content: 'Say hello.' },
    ],
    maxOutputTokens: Math.min(configuration.maxOutputTokens ?? 64, 64),
    reasoningEffort: configuration.openaiReasoningEffort ?? 'low',
    timeoutMs: configuration.aiTimeoutMs,
  };

  const outcome = await adapter.complete(request);

  if (!outcome.ok) {
    process.stderr.write(`The provider did not answer: ${outcome.failure.message}\n`);
    return 1;
  }

  const response = outcome.response;
  const usage = response.usage;

  process.stdout.write(
    [
      'The provider answered.',
      `  model: ${response.model}`,
      `  finish reason: ${response.finishReason}`,
      `  answer characters: ${response.content.length}`,
      usage === null
        ? '  usage: the provider reported none'
        : [
            `  usage: ${usage.freshInputTokens} fresh input, ${usage.cachedInputTokens} cached input, ${usage.outputTokens} output`,
            `  reasoning reported: ${usage.reasoningReported}`,
          ].join('\n'),
      `  provider request: ${response.providerRequestId ?? 'none'}`,
      '',
    ].join('\n'),
  );

  return usage === null ? 1 : 0;
}

void main().then((code) => {
  process.exitCode = code;
});
