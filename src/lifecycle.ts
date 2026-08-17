   
                     
  
                                                                                            
                                                                                           
                                                                                    
                                                                                           
                                                                           
   
export interface Closable {
  close(): Promise<void>;
}

export interface ShutdownOptions {
                                                     
  readonly timeoutMs: number;
                                                     
  readonly onTimeout: (timeoutMs: number) => void;
     
                                            
    
                                                                                        
                                                                                    
     
  readonly beforeClose?: () => Promise<void>;
     
                                            
    
                                                                                         
                                                                                       
                                      
     
  readonly releaseIdle?: () => void;
     
                                            
    
                                                                                        
                                                                                     
                            
     
  readonly forceClose?: () => void;
}

                                                                                      
export const CONNECTION_GRACE_MS = 1_000;

export function createShutdownHandler(
  app: Closable,
  exit: (code: number) => void,
  options: ShutdownOptions,
): () => void {
  let stopping = false;

  return (): void => {
    if (stopping) {
      return;
    }
    stopping = true;

    const timer = setTimeout(() => {
      options.onTimeout(options.timeoutMs);
      exit(1);
    }, options.timeoutMs);

    const finish = (code: number): void => {
      clearTimeout(timer);
      exit(code);
    };

    const close = async (): Promise<void> => {
      const release = options.releaseIdle;
      const releaser = release === undefined ? undefined : setInterval(release, 50);
      const force = options.forceClose;
      const forcer = force === undefined ? undefined : setTimeout(force, CONNECTION_GRACE_MS);
      try {
        await app.close();
        finish(0);
      } catch {
        finish(1);
      } finally {
        if (releaser !== undefined) {
          clearInterval(releaser);
        }
        if (forcer !== undefined) {
          clearTimeout(forcer);
        }
      }
    };

    const wait = options.beforeClose === undefined ? Promise.resolve() : options.beforeClose();

    void wait.then(close, () => finish(1));
  };
}
