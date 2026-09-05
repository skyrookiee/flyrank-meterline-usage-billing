   
                                   
  
                                                                             
                                                                                   
                                                                                  
                                                                    
   

export const TENS: Readonly<Record<string, number>> = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};

export const ONES: Readonly<Record<string, number>> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
};

   
                                             
  
                                                                                       
                                                                                         
                                                                                         
   
export const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
  hundred: 100,
  ...compositeNumbers(),
};

export function compositeNumbers(): Record<string, number> {
  const numbers: Record<string, number> = {};

  for (const [tens, base] of Object.entries(TENS)) {
    for (const [one, value] of Object.entries(ONES)) {
      numbers[`${tens}-${one}`] = base + value;
    }
  }

  return numbers;
}

                                                                                           
export function wordsToNumber(phrase: string): number | undefined {
  let total = 0;
  let found = false;

  for (const part of phrase.split(/\s+and\s+|\s+/)) {
    const value = NUMBER_WORDS[part];

    if (value === undefined) {
      return undefined;
    }

    if (value === 100) {
      total = (total === 0 ? 1 : total) * 100;
      found = true;
      continue;
    }

    found = true;
    total += value;
  }

  return found ? total : undefined;
}
