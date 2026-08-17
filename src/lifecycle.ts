   
                     
  
                                                                                            
                                                                                           
                                                                                    
                                                                                           
                                                                           
   
export interface Closable {
  close(): Promise<void>;
}

export function createShutdownHandler(app: Closable, exit: (code: number) => void): () => void {
  return (): void => {
    void app.close().then(() => {
      exit(0);
    });
  };
}
