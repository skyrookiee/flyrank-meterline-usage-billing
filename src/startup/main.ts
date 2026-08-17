import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import {
  HEALTH_FAILURE_BUDGET,
  HEALTH_INTERVAL_MS,
  HEALTH_SOURCE_PATH,
  HEALTH_TIMEOUT_MS,
} from '../deployment/container-health';
import { setLogLevel, writeLog } from '../logging/logger';
import { watchReadiness } from './health-watchdog';
import { runPhases } from './phases';
import type { Phase, PhaseOutcome, PhaseReport } from './phases';
import { Database, runCommand } from './postgres';
import { waitForDatabase } from './readiness';
import {
  APPLICATION_ENTRY,
  APPLICATION_USER,
  POSTGRES_MAJOR,
  SCHEMA_ENTRY,
  readSettings,
} from './settings';
import type { StartupSettings } from './settings';
import { terminate } from './termination';

   
                                 
  
                                                                                  
                                                                                     
                                                                                   
                                                                                         
                 
  
                                                                                       
                                                      
   

const READINESS_DEADLINE_MS = 60_000;

                                      
const READINESS_DELAY_MS = 500;

                                                                            
let applicationExit: Promise<number> = new Promise<number>(() => undefined);

                                                 
let application: ChildProcess | undefined;

                                                  
let terminating = false;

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

  const phases: Phase[] = [
    { name: 'cluster', run: () => clusterPhase(database) },
    { name: 'database', run: () => databasePhase(database) },
    { name: 'readiness', run: () => readinessPhase(database) },
    { name: 'schema', run: () => schemaPhase(database, settings) },
    { name: 'application', run: () => applicationPhase() },
  ];

  process.on('SIGTERM', () => {
    void onSignal(database, settings);
  });
  process.on('SIGINT', () => {
    void onSignal(database, settings);
  });

  try {
    await runPhases(phases, report);
  } catch {
                                                                                        
                                                                                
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
      await endContainer(database, settings, true);
    },
  });

  const status = await applicationExit;
  if (terminating) {
    return;
  }

                                                                                 
                                                                                   
  await stopDatabase(database);
  process.exitCode = status;
}

async function clusterPhase(database: Database): Promise<PhaseOutcome> {
  const major = await database.serverMajorVersion();
  if (major !== POSTGRES_MAJOR) {
    throw new Error(
      `The image carries PostgreSQL ${major}, and the program requires ${POSTGRES_MAJOR}.`,
    );
  }

  const version = database.clusterVersion();
  if (version === null) {
    await database.initialiseCluster();
    return { outcome: 'created' };
  }
  if (version !== POSTGRES_MAJOR) {
    throw new Error(
      `The volume holds a cluster of version ${version}, and the program requires ${POSTGRES_MAJOR}.`,
    );
  }
  return { outcome: 'reused' };
}

async function databasePhase(database: Database): Promise<PhaseOutcome> {
  await database.startServer();
  await database.createDatabaseIfMissing();
  return { outcome: 'started' };
}

async function readinessPhase(database: Database): Promise<PhaseOutcome> {
  const attempts = await waitForDatabase({
    deadlineMs: READINESS_DEADLINE_MS,
    delayMs: READINESS_DELAY_MS,
    probe: async () => {
      try {
        await database.query('SELECT 1');
        return true;
      } catch {
        return false;
      }
    },
    now: () => Date.now(),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  });
  return { outcome: 'ready', details: { attempts } };
}

                                                                                
async function schemaPhase(database: Database, settings: StartupSettings): Promise<PhaseOutcome> {
  const before = (await database.recordedAssets()).length;

  const result = await runCommand(
    'setpriv',
    [
      `--reuid=${APPLICATION_USER}`,
      `--regid=${APPLICATION_USER}`,
      '--init-groups',
      '--',
      process.execPath,
      SCHEMA_ENTRY,
      settings.migrationsDirectory,
    ],
    { env: { ...process.env, PGPASSWORD: settings.databasePassword } },
  );
  if (result.code !== 0) {
    throw new Error(result.stderr.trim() || 'The schema step failed.');
  }

  const after = (await database.recordedAssets()).length;
  return {
    outcome: after > before ? 'applied' : 'unchanged',
    details: { recorded: after },
  };
}

function applicationPhase(): Promise<PhaseOutcome> {
  const child = spawn(
    'setpriv',
    [
      `--reuid=${APPLICATION_USER}`,
      `--regid=${APPLICATION_USER}`,
      '--init-groups',
      '--',
      process.execPath,
      APPLICATION_ENTRY,
    ],
    { env: process.env, stdio: 'inherit' },
  );

  application = child;
  applicationExit = new Promise<number>((resolve) => {
    child.on('exit', (code) => {
      resolve(code ?? 1);
    });
    child.on('error', (error) => {
      writeLog('error', 'startup.phase', {
        phase: 'application',
        outcome: 'failed',
        reason: message(error),
      });
      resolve(1);
    });
  });

  return Promise.resolve({ outcome: 'started' });
}

async function onSignal(database: Database, settings: StartupSettings): Promise<void> {
  if (terminating) {
    return;
  }
  terminating = true;
  await endContainer(database, settings, false);
}

   
                               
  
                                                                                      
                                                                                    
   
async function endContainer(
  database: Database,
  settings: StartupSettings,
  unhealthy: boolean,
): Promise<void> {
  await terminate({
    stopAcceptingRequests: () => {
      application?.kill('SIGTERM');
    },
    drain: () => waitForApplication(settings.drainTimeoutMs),
    closeDatabasePool: () => database.close(),
    stopDatabase: () => stopDatabase(database),
    exit: (code) => {
      const status = unhealthy ? 1 : code;
      writeLog('info', 'startup.stopped', { status });
      process.exitCode = status;
                                                                                      
      if (application !== undefined) {
        application.kill('SIGKILL');
        application.unref();
      }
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

function waitForApplication(timeoutMs: number): Promise<number | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), timeoutMs);
    void applicationExit.then((code) => {
      clearTimeout(timer);
      resolve(code);
    });
  });
}

                                                                    
async function stopDatabase(database: Database): Promise<void> {
  try {
    await database.stopServer();
  } catch (error) {
    writeLog('warn', 'startup.phase', {
      phase: 'database',
      outcome: 'not_stopped',
      reason: message(error),
    });
  }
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
