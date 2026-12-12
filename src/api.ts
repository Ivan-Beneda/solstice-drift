import { replay } from './flight.ts';

/** Accept only the replay, never a submitted score. A host should cap POSTs at 32 KiB. */
export function handle(data: unknown) {
  if (
    !data ||
    typeof data !== 'object' ||
    Array.isArray(data) ||
    !('v' in data) ||
    !('sector' in data) ||
    !('inputs' in data) ||
    Object.keys(data).length !== 3 ||
    data.v !== 1 ||
    typeof data.sector !== 'number' ||
    typeof data.inputs !== 'string'
  )
    throw Error('Invalid replay fields');
  return replay(data.sector, data.inputs);
}
