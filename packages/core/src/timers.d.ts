// core is pure logic and has no DOM or Node typings; every worker and browser has setTimeout, and
// the equity worker uses it only to let messages in between slices of work.
declare function setTimeout(handler: (...args: never[]) => void, ms?: number): unknown;
