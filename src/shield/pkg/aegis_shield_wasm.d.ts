/* tslint:disable */
/* eslint-disable */
export function transfer_amount_prove(seed_hex: string, notes_hex: string, recipient_hex: string, amount: bigint, memo: string, frontier_hex: string): string;
export function note_nullifier(seed_hex: string, note_hex: string): string;
export function unshield_amount_prove(seed_hex: string, notes_hex: string, payout_hex: string, amount: bigint, frontier_hex: string): string;
export function unshield_prove(seed_hex: string, note_hex: string, payout_hex: string, frontier_hex: string): string;
export function shield_prove(seed_hex: string, recipient_hex: string, amount: bigint, memo: string, frontier_hex: string): string;
export function shield_keys(seed_hex: string): string;
export function transfer_prove(seed_hex: string, note_hex: string, recipient_hex: string, frontier_hex: string): string;
export function scan_chain(incoming_hex: string, frontier_hex: string, calldatas: string): string;
export function scan_notes(incoming_hex: string, frontier_hex: string, calldata_hex: string): string;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
  readonly memory: WebAssembly.Memory;
  readonly note_nullifier: (a: number, b: number, c: number, d: number) => [number, number, number, number];
  readonly scan_chain: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number, number, number];
  readonly scan_notes: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number, number, number];
  readonly shield_keys: (a: number, b: number) => [number, number, number, number];
  readonly shield_prove: (a: number, b: number, c: number, d: number, e: bigint, f: number, g: number, h: number, i: number) => [number, number, number, number];
  readonly transfer_amount_prove: (a: number, b: number, c: number, d: number, e: number, f: number, g: bigint, h: number, i: number, j: number, k: number) => [number, number, number, number];
  readonly transfer_prove: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number, number, number];
  readonly unshield_amount_prove: (a: number, b: number, c: number, d: number, e: number, f: number, g: bigint, h: number, i: number) => [number, number, number, number];
  readonly unshield_prove: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number, number, number];
  readonly __wbindgen_exn_store: (a: number) => void;
  readonly __externref_table_alloc: () => number;
  readonly __wbindgen_export_2: WebAssembly.Table;
  readonly __wbindgen_malloc: (a: number, b: number) => number;
  readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
  readonly __externref_table_dealloc: (a: number) => void;
  readonly __wbindgen_free: (a: number, b: number, c: number) => void;
  readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;
/**
* Instantiates the given `module`, which can either be bytes or
* a precompiled `WebAssembly.Module`.
*
* @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
*
* @returns {InitOutput}
*/
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
* If `module_or_path` is {RequestInfo} or {URL}, makes a request and
* for everything else, calls `WebAssembly.instantiate` directly.
*
* @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
*
* @returns {Promise<InitOutput>}
*/
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
