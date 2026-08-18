   
                                                     
  
                                                                                          
                             
   

export interface LogCapture {
  readonly lines: string[];
  restore(): void;
}

export function captureLogLines(): LogCapture {
  const lines: string[] = [];
  const spy = jest.spyOn(process.stdout, 'write').mockImplementation((chunk: unknown): boolean => {
    lines.push(String(chunk));
    return true;
  });

  return {
    lines,
    restore: () => {
      spy.mockRestore();
    },
  };
}

                                                                                    
export function parseLogLines(lines: readonly string[]): Record<string, unknown>[] {
  return lines
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as Record<string, unknown>);
}

   
                                                             
  
                                                                                           
                                    
   
export async function waitForLogLines(
  capture: LogCapture,
  count: number,
  timeoutMs = 2_000,
): Promise<Record<string, unknown>[]> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const parsed = parseLogLines(capture.lines);
    if (parsed.length >= count) {
      return parsed;
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return parseLogLines(capture.lines);
}

   
                                                                           
  
                                                                                               
                                                                                             
   
export async function waitForEventLines(
  capture: LogCapture,
  event: string,
  count: number,
  timeoutMs = 2_000,
): Promise<Record<string, unknown>[]> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const parsed = parseLogLines(capture.lines).filter((line) => line.event === event);
    if (parsed.length >= count || Date.now() >= deadline) {
      return parsed;
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}
