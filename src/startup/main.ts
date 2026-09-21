import {
  HEALTH_FAILURE_BUDGET,
  HEALTH_INTERVAL_MS,
  HEALTH_SOURCE_PATH,
  HEALTH_TIMEOUT_MS,
} from '../deployment/container-health';
import { setLogLevel, writeLog } from '../logging/logger';
import { ApplicationProcess } from './application-process';
import { watchReadiness } from './health-watchdog';
import { runPhases } from './phases';
import type { Phase, PhaseReport } from './phases';
import { Database } from './postgres';
import { readSettings } from './settings';
import type { StartupSettings } from './settings';
import {
  applicationPhase,
  clusterPhase,
  databasePhase,
  readinessPhase,
  schemaPhase,
  stopDatabase,
} from './startup-phases';
import { StartupRefused } from './startup-refused';
import { terminate } from './termination';

   
                                 
  
                                                                                  
                                                                                     
                                                                                   
                                                                                         
                 
  
                                                                                       
                                                      
  
                                                                                       
                                                                              
   

                                                  
let terminating = false;

                                                                    
let refusalStop: (() => void) | undefined;

async function main(): Promise<void> {
                                                                                        
                                           
  setLogLevel('info');

  let settings: StartupSettings;
  try {
    settings = readSettings(process.env);
  } catch (error) {
    writeLog('error', 'startup.refused', { reason: message(error) });
    process.exitCode = 1;
    return;
  }

  const database = new Database(settings);
  const application = new ApplicationProcess();

  const phases: Phase[] = [
    { name: 'cluster', run: () => clusterPhase(database) },
    { name: 'database', run: () => databasePhase(database) },
    { name: 'readiness', run: () => readinessPhase(database) },
    { name: 'schema', run: () => schemaPhase(database, settings) },
    { name: 'application', run: () => applicationPhase(application) },
  ];

  process.on('SIGTERM', () => {
    void onSignal(database, settings, application);
  });
  process.on('SIGINT', () => {
    void onSignal(database, settings, application);
  });

  try {
    await runPhases(phases, report);
  } catch (error) {
    if (error instanceof StartupRefused) {
      await refuse(database, error);
      return;
    }
                                                                                        
                                                                                
    await stopDatabase(database);
    process.exitCode = 1;
    return;
  }

                                                                                            
                                                                                         
                                                                                 
  void watchReadiness({
    intervalMs: HEALTH_INTERVAL_MS,
                                                                                         
                                
    budget: HEALTH_FAILURE_BUDGET + 1,
    probe: () => probeReadiness(settings.applicationPort),
    sleep: (ms) =>
      new Promise((resolve) => {
        setTimeout(resolve, ms).unref();
      }),
    stopping: () => terminating,
    onUnhealthy: async () => {
      terminating = true;
      writeLog('error', 'startup.phase', {
        phase: 'health',
        outcome: 'failed',
        reason: 'the application stopped answering its readiness endpoint',
      });
      await endContainer(database, settings, application, true);
    },
  });

  const status = await application.exit();
  if (terminating) {
    return;
  }

                                                                                 
                                                                                   
  await stopDatabase(database);
  process.exitCode = status;
}

async function onSignal(
  database: Database,
  settings: StartupSettings,
  application: ApplicationProcess,
): Promise<void> {
  if (terminating) {
    return;
  }
  terminating = true;

                                                                                         
                                                             
  if (refusalStop !== undefined) {
    refusalStop();
    return;
  }

  await endContainer(database, settings, application, false);
}

   
                                                                                   
  
                                                                                         
                                                                                      
                                                                                       
   
async function refuse(database: Database, error: StartupRefused): Promise<void> {
  writeLog('error', 'startup.refused', {
    phase: error.phase,
    reason: error.reason,
    remedy: error.remedy,
  });

                                                                                       
                                                                       
  const keeper = setInterval(() => undefined, 60_000);
  await new Promise<void>((resolve) => {
    refusalStop = () => {
      clearInterval(keeper);
      resolve();
    };
  });
  refusalStop = undefined;

  await stopDatabase(database);
}

   
                               
  
                                                                                      
                                                                                    
   
async function endContainer(
  database: Database,
  settings: StartupSettings,
  application: ApplicationProcess,
  unhealthy: boolean,
): Promise<void> {
  await terminate({
    stopAcceptingRequests: () => {
      application.stop();
    },
    drain: () => waitForApplication(application, settings.drainTimeoutMs),
    closeDatabasePool: () => database.close(),
    stopDatabase: () => stopDatabase(database),
    exit: (code) => {
      const status = unhealthy ? 1 : code;
      writeLog('info', 'startup.stopped', { status });
      process.exitCode = status;
                                                                                      
      application.release();
    },
  });
}

                                                                                          
async function probeReadiness(port: number): Promise<boolean> {
  try {
    const response = await fetch(`http://127.0.0.1:${port}${HEALTH_SOURCE_PATH}`, {
      signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
    });
    await response.body?.cancel();
    return response.status === 200;
  } catch {
    return false;
  }
}

function waitForApplication(
  application: ApplicationProcess,
  timeoutMs: number,
): Promise<number | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), timeoutMs);
    void application.exit().then((code) => {
      clearTimeout(timer);
      resolve(code);
    });
  });
}

                                                            
function report(result: PhaseReport): void {
  writeLog(result.outcome === 'failed' ? 'error' : 'info', 'startup.phase', {
    phase: result.phase,
    outcome: result.outcome,
    durationMs: result.durationMs,
    ...(result.details ?? {}),
    ...(result.reason === undefined ? {} : { reason: result.reason }),
  });
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

void main().catch((error) => {
  writeLog('error', 'startup.failed', { reason: message(error) });
  process.exitCode = 1;
});
