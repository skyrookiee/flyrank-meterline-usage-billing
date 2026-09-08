import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { writeLog } from '../logging/logger';
import { APPLICATION_ENTRY, APPLICATION_USER } from './settings';

   
                                      
  
                                                                                           
                                                                                         
                                                                                           
                                                                                        
   

export class ApplicationProcess {
                                                   
  #child: ChildProcess | undefined;

                                                                              
  #exit: Promise<number> = new Promise<number>(() => undefined);

     
                                                               
    
                                                                                            
                                           
     
  start(): void {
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

    this.#child = child;
    this.#exit = new Promise<number>((resolve) => {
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
  }

                                                                              
  exit(): Promise<number> {
    return this.#exit;
  }

  stop(): void {
    this.#child?.kill('SIGTERM');
  }

     
                                                  
    
                                                                                        
                                               
     
  release(): void {
    if (this.#child === undefined) {
      return;
    }

    this.#child.kill('SIGKILL');
    this.#child.unref();
  }
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
