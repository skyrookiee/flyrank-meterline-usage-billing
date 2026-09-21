   
                    
  
                                                                                           
                                                                                          
                           
   

import { StartupRefused } from './startup-refused';

export interface PhaseOutcome {
  readonly outcome: string;
  readonly details?: Readonly<Record<string, unknown>>;
}

export interface Phase {
  readonly name: string;
                          
  readonly run: () => Promise<PhaseOutcome>;
}

export interface PhaseReport {
  readonly phase: string;
  readonly outcome: string;
  readonly durationMs: number;
  readonly details?: Readonly<Record<string, unknown>>;
  readonly reason?: string;
}

                                                                    
export class PhaseFailed extends Error {
  constructor(
    readonly phase: string,
    readonly reason: string,
  ) {
    super(`The ${phase} phase failed: ${reason}`);
    this.name = 'PhaseFailed';
  }
}

export async function runPhases(
  phases: readonly Phase[],
  report: (report: PhaseReport) => void,
): Promise<void> {
  for (const phase of phases) {
    const startedAt = Date.now();
    try {
      const result = await phase.run();
      report({
        phase: phase.name,
        outcome: result.outcome,
        durationMs: Date.now() - startedAt,
        ...(result.details === undefined ? {} : { details: result.details }),
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      report({
        phase: phase.name,
        outcome: 'failed',
        durationMs: Date.now() - startedAt,
        reason,
      });
      if (error instanceof StartupRefused) {
        throw error;
      }
      throw new PhaseFailed(phase.name, reason);
    }
  }
}
