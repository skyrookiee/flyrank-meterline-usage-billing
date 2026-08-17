   
                     
  
                                                                                            
                                                                                           
                                                                                    
                                                                                           
                                                                           
   
export interface Closable {
  close(): Promise<void>;
}

export interface ShutdownOptions {
                                                     
  readonly timeoutMs: number;
                                                     
  readonly onTimeout: (timeoutMs: number) => void;
     
                                            
    
                                                                                         
                                                                                       
                                      
     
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

    const release = options.releaseIdle;
    const releaser = release === undefined ? undefined : setInterval(release, 50);

    void app.close().then(
      () => {
        clearTimeout(timer);
        if (releaser !== undefined) {
          clearInterval(releaser);
        }
        exit(0);
      },
      () => {
        clearTimeout(timer);
        if (releaser !== undefined) {
          clearInterval(releaser);
        }
        exit(1);
      },
    );
  };
}
