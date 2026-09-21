import { renderUsd } from '../costing/cost-engine';
import { MAX_EXACT_INTEGER } from '../database/exact-integer';
import type { ProjectionReport } from './usage-report-types';

   
                         
  
                                                                                        
                                                                                 
                                                                                       
                                                      
  
                                                                           
                                                                     
  
                                                                                          
                                                  
   
export interface ProjectionSettings {
  readonly floorMs: number;
  readonly maxFactor: number;
}

export const DEFAULT_PROJECTION: ProjectionSettings = {
  floorMs: 60 * 60 * 1000,
  maxFactor: 10,
};

                                         
export function projectionOf(
  costNano: number,
  periodMs: number,
  elapsedMs: number,
  settings: ProjectionSettings = DEFAULT_PROJECTION,
): ProjectionReport {
  const elapsed = Math.min(periodMs, Math.max(0, elapsedMs));

  if (costNano <= 0) {
    return answered(0, 'no-usage', elapsed, periodMs, settings.floorMs);
  }

  if (periodMs <= 0 || elapsed < settings.floorMs) {
    return unanswered('insufficient-elapsed', elapsed, periodMs, settings.floorMs);
  }

  const scaled = (BigInt(costNano) * BigInt(periodMs)) / BigInt(elapsed);
  const cap = BigInt(costNano) * BigInt(settings.maxFactor);
  const bounded = scaled > cap ? cap : scaled;
  const projected = bounded > BigInt(MAX_EXACT_INTEGER) ? MAX_EXACT_INTEGER : Number(bounded);

  return answered(projected, 'elapsed', elapsed, periodMs, settings.floorMs);
}

function answered(
  projectedNano: number,
  basis: 'elapsed' | 'no-usage',
  elapsedMs: number,
  periodMs: number,
  floorMs: number,
): ProjectionReport {
  return {
    projectedNano,
    projectedUsd: renderUsd(projectedNano),
    basis,
    elapsedMs,
    periodMs,
    floorMs,
  };
}

function unanswered(
  basis: 'insufficient-elapsed',
  elapsedMs: number,
  periodMs: number,
  floorMs: number,
): ProjectionReport {
  return {
    projectedNano: null,
    projectedUsd: null,
    basis,
    elapsedMs,
    periodMs,
    floorMs,
  };
}
