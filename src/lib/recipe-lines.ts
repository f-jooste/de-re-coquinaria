export interface RecipeLine {
  text: string;
  heading: boolean;
}

export interface StepLine extends RecipeLine {
  // Counts from 1 under each Sub-heading; a Sub-heading has none.
  number: number | null;
}

// An Ingredient or step line ending in a colon is a Sub-heading, e.g. "For the sauce:".
export function parseRecipeLines(lines: string[]): RecipeLine[] {
  return lines.map((text) => ({ text, heading: text.trim().endsWith(':') }));
}

export function parseStepLines(steps: string[]): StepLine[] {
  let number = 0;
  return parseRecipeLines(steps).map((line) => {
    number = line.heading ? 0 : number + 1;
    return { ...line, number: line.heading ? null : number };
  });
}
