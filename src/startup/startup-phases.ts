import { writeLog } from '../logging/logger';
import type { ApplicationProcess } from './application-process';
import { verifyClusterPassword } from './cluster-password';
import { runCommand } from './postgres';
import type { Database } from './postgres';
import { waitForDatabase } from './readiness';
import { APPLICATION_USER, POSTGRES_MAJOR, SCHEMA_ENTRY } from './settings';
import type { StartupSettings } from './settings';
import type { PhaseOutcome } from './phases';

   
                                         
  
                                                                                            
                                                                                             
                                                                                        
                                                                                      
   

const READINESS_DEADLINE_MS = 60_000;

                                      
const READINESS_DELAY_MS = 500;

export async function clusterPhase(database: Database): Promise<PhaseOutcome> {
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

export async function databasePhase(database: Database): Promise<PhaseOutcome> {
  await database.startServer();
  await verifyClusterPassword(database);
  await database.createDatabaseIfMissing();
  return { outcome: 'started' };
}

export async function readinessPhase(database: Database): Promise<PhaseOutcome> {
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

                                                                                
export async function schemaPhase(
  database: Database,
  settings: StartupSettings,
): Promise<PhaseOutcome> {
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

export function applicationPhase(application: ApplicationProcess): Promise<PhaseOutcome> {
  application.start();
  return Promise.resolve({ outcome: 'started' });
}

                                                                    
export async function stopDatabase(database: Database): Promise<void> {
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

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
