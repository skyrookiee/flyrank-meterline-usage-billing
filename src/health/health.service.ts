import { Injectable } from '@nestjs/common';
import { SERVICE_ID, SERVICE_VERSION } from '../service-identity';
import { ServiceState } from './service-state';

   
                             
  
                                                                                        
                                                                                       
                                                
   

export interface LivenessBody {
  readonly status: 'ok';
  readonly service: string;
  readonly version: string;
  readonly uptimeSeconds: number;
}

export interface CheckResult {
  readonly status: 'ok' | 'unavailable';
  readonly latencyMs?: number;
}

export interface ReadinessCheck {
  readonly name: string;
  run(): Promise<CheckResult>;
}

export interface ReadinessBody {
  readonly status: 'ok' | 'degraded';
  readonly checks: Record<string, CheckResult>;
}

                                                         
export function degradedBody(checks: Record<string, CheckResult> = {}): ReadinessBody {
  return { status: 'degraded', checks };
}

@Injectable()
export class HealthService {
  private readonly checks = new Map<string, ReadinessCheck>();
  private readonly startedAt = process.hrtime.bigint();

  constructor(private readonly state: ServiceState) {}

                                                         
  register(check: ReadinessCheck): void {
    this.checks.set(check.name, check);
  }

                                                                                       
  liveness(): LivenessBody {
    return {
      status: 'ok',
      service: SERVICE_ID,
      version: SERVICE_VERSION,
      uptimeSeconds: Math.floor(Number(process.hrtime.bigint() - this.startedAt) / 1_000_000_000),
    };
  }

                                                                           
  async readiness(): Promise<ReadinessBody> {
    const checks: Record<string, CheckResult> = {};
    let degraded = this.state.isDraining();

    for (const [name, check] of this.checks) {
      const result = await this.runCheck(check);
      checks[name] = result;
      if (result.status === 'unavailable') {
        degraded = true;
      }
    }

    return { status: degraded ? 'degraded' : 'ok', checks };
  }

  private async runCheck(check: ReadinessCheck): Promise<CheckResult> {
    try {
      return await check.run();
    } catch {
                                                                           
      return { status: 'unavailable' };
    }
  }
}
