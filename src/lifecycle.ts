   
                     
  
                                                                                            
                                                                                           
                                                                                    
                                                                                           
                                                                           
   
export interface Closable {
  close(): Promise<void>;
}

export interface ShutdownOptions {
                                                     
  readonly timeoutMs: number;
                                                     
  readonly onTimeout: (timeoutMs: number) => void;
     
                                            
    
                                                                                        
                                                                                    
     
  readonly beforeClose?: () => Promise<void>;
     
                                            
    
                                                                                         
                                                                                       
                                      
     
  readonly releaseIdle?: () => void;
}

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
      try {
        await app.close();
        finish(0);
      } catch {
        finish(1);
      } finally {
        if (releaser !== undefined) {
          clearInterval(releaser);
        }
      }
    };

    const wait = options.beforeClose === undefined ? Promise.resolve() : options.beforeClose();

    void wait.then(close, () => finish(1));
  };
}
