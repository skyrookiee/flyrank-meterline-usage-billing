import type { LogLevel, NodeEnvironment } from '../config/configuration';
import { currentRequestContext } from '../http/request-context';
import { redact } from './redact';

   
                      
  
                                                                                          
                                                                                          
                                                                                          
                                 
   

export interface LogFields {
  readonly [key: string]: unknown;
}

const LEVEL_ORDER: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

let level: LogLevel = 'info';

                                        
export function setLogLevel(next: LogLevel): void {
  level = next;
}

export function currentLogLevel(): LogLevel {
  return level;
}

   
                                   
  
                                                                                         
                                                                                             
                                                                                             
                                   
   
export function effectiveLogLevel(
  configured: LogLevel,
  nodeEnv: NodeEnvironment | undefined,
): LogLevel {
  if (nodeEnv !== 'production') {
    return configured;
  }
  return LEVEL_ORDER[configured] < LEVEL_ORDER.info ? 'info' : configured;
}

   
                               
  
                                                                                          
                                                       
   
export function writeLog(eventLevel: LogLevel, event: string, fields: LogFields = {}): void {
  if (LEVEL_ORDER[eventLevel] < LEVEL_ORDER[level]) {
    return;
  }

  const record: Record<string, unknown> = {
    ts: new Date().toISOString(),
    level: eventLevel,
    event,
    requestId: currentRequestContext()?.requestId ?? null,
  };

                                                                                        
                                                                          
  const safe = redact(fields) as Record<string, unknown>;
  for (const [key, value] of Object.entries(safe)) {
    if (key in record) {
      continue;
    }
    if (key === 'body' && eventLevel !== 'debug') {
      continue;
    }
    record[key] = value;
  }

  process.stdout.write(`${JSON.stringify(record)}\n`);
}
