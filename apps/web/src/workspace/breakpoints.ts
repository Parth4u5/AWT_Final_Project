/** Returns the breakpoint that should pause execution at the given line. */
export function matchingBreakpoint(
  breakpoints: readonly number[],
  line: number,
): number | null {
  return breakpoints.includes(line) ? line : null;
}
