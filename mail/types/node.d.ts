// The few parts of Node the ordinary server uses, written down here so the engine type-checks with no download (as ts/types does).
declare module "node:sqlite" {
  type V = string | number | null | Uint8Array;
  export class StatementSync { run(...p: V[]): { changes: number | bigint; lastInsertRowid: number | bigint }; all(...p: V[]): unknown[]; }
  export class DatabaseSync { constructor(path: string); exec(sql: string): void; prepare(sql: string): StatementSync; close(): void; }
}
declare module "node:fs/promises" {
  export function mkdir(p: string, o?: { recursive?: boolean }): Promise<unknown>; export function readFile(p: string): Promise<Uint8Array>; export function writeFile(p: string, b: Uint8Array | string): Promise<void>;
  export function rename(a: string, b: string): Promise<void>; export function rm(p: string, o?: { force?: boolean; recursive?: boolean }): Promise<void>; export function readdir(p: string, o: { withFileTypes: true }): Promise<{ name: string; isDirectory(): boolean }[]>;
  export function open(p: string, flags: string): Promise<{ writeFile(b: Uint8Array): Promise<void>; sync(): Promise<void>; close(): Promise<void> }>; export function mkdtemp(p: string): Promise<string>;
}
declare module "node:fs" { export function copyFileSync(a: string, b: string): void; export function mkdirSync(p: string, o?: { recursive?: boolean }): void; export function readFileSync(p: string | URL, enc: "utf8"): string; export function readFileSync(p: string | URL): Uint8Array; export function existsSync(p: string): boolean; export function statSync(p: string): { size: number }; export function mkdtempSync(p: string): string; export function writeFileSync(p: string, b: Uint8Array): void; export function rmSync(p: string, o?: { recursive?: boolean; force?: boolean }): void; }
declare module "node:path" { export function join(...p: string[]): string; export function dirname(p: string): string; }
declare module "node:os" { export function tmpdir(): string; }
declare module "node:net" {
  export interface Socket { on(e: "data", f: (b: Uint8Array) => void): this; on(e: "error", f: (e: Error) => void): this; on(e: "close" | "end" | "timeout" | "connect" | "drain", f: () => void): this; once(e: "drain" | "close" | "connect", f: () => void): this; removeAllListeners(e?: string): this;
    write(b: Uint8Array | string): boolean; end(b?: string): void; destroy(): void; setTimeout(ms: number): this; setNoDelay(on: boolean): this; pause(): this; resume(): this; readonly remoteAddress?: string; readonly destroyed: boolean }
  export interface Server { on(e: "connection", f: (s: Socket) => void): this; listen(port: number, host: string, f: () => void): this; listen(port: number, host: string, backlog: number, f: () => void): this; close(f?: () => void): this; address(): { port: number }; on(e: "error", f: (e: Error) => void): this; readonly listening: boolean }
  export function createServer(o: { pauseOnConnect?: boolean }, f: (s: Socket) => void): Server; export function connect(port: number, host: string): Socket;
}
declare module "cloudflare:sockets" { export function connect(a: { hostname: string; port: number }, o: { secureTransport: "on" }): { readonly readable: ReadableStream<Uint8Array>; readonly writable: WritableStream<Uint8Array>; close(): Promise<void> }; }
declare module "node:tls" { import type { Socket } from "node:net"; export class TLSSocket { constructor(s: Socket, o: { isServer: true; secureContext: unknown }); } export function createSecureContext(o: { key: string; cert: string }): unknown; export function connect(o: { socket: Socket; servername?: string; rejectUnauthorized?: boolean; ca?: string }): Socket; export function createServer(o: { key: string; cert: string }, on: (s: Socket) => void): { listen(port: number, host: string, f: () => void): void; address(): unknown; close(): void }; }
declare module "node:dns/promises" { export function resolve4(n: string): Promise<string[]>; export function resolve6(n: string): Promise<string[]>; export function resolveCname(n: string): Promise<string[]>; export function resolveNs(n: string): Promise<string[]>; export function resolveTxt(n: string): Promise<string[][]>; export function resolveMx(n: string): Promise<{ exchange: string; priority: number }[]>; }
declare module "node:child_process" { export function execFileSync(f: string, a: string[], o?: { stdio?: "ignore" | "pipe" }): Uint8Array; }
declare module "cloudflare:email" { export class EmailMessage { constructor(from: string, to: string, raw: ReadableStream | string); } }
declare module "node:test" { export function test(name: string, f: () => void | Promise<void>): void; }
declare module "node:assert/strict" { const a: { equal(x: unknown, y: unknown, m?: string): void; notEqual(x: unknown, y: unknown, m?: string): void; deepEqual(x: unknown, y: unknown, m?: string): void; ok(x: unknown, m?: string): asserts x; throws(f: () => unknown, m?: unknown, why?: string): void; rejects(f: () => Promise<unknown>, m?: unknown): Promise<void>; match(x: string, r: RegExp, m?: string): void; doesNotMatch(x: string, r: RegExp, m?: string): void }; export default a; }
declare module "node:zlib" { export function gunzipSync(b: Uint8Array): Uint8Array; export function inflateSync(b: Uint8Array): Uint8Array; export function inflateRawSync(b: Uint8Array): Uint8Array; export function brotliDecompressSync(b: Uint8Array): Uint8Array; export function deflateRawSync(b: Uint8Array): Uint8Array; export function deflateSync(b: Uint8Array): Uint8Array; export function gzip(b: Uint8Array, o: object, done: (e: Error | null, b: Uint8Array) => void): void; export function brotliCompress(b: Uint8Array, o: object, done: (e: Error | null, b: Uint8Array) => void): void; export const constants: { BROTLI_PARAM_QUALITY: number }; }
declare function setTimeout(f: () => void, ms: number): { unref(): void };
declare const process: { report?: { getReport(): { userLimits?: { open_files?: { soft: number | string } } } }; env: Record<string, string | undefined>; memoryUsage(): { rss: number } };
declare module "node:crypto" { export interface Hash { update(b: Uint8Array): Hash; digest(e: "hex"): string } export function createHash(a: string): Hash; }
declare module "node:http" {
  import type { Socket } from "node:net";
  export interface Incoming extends AsyncIterable<Uint8Array> { method?: string; url?: string; headers: Record<string, string | string[] | undefined>; statusCode?: number; socket: Socket; destroy(): void; on(e: "data", f: (b: Uint8Array) => void): this; on(e: "end", f: () => void): this; on(e: "error", f: (e: Error) => void): this }
  export interface Outgoing { setHeader(k: string, v: string): void; writeHead(s: number, h?: Record<string, string | string[]>): void; end(b?: Uint8Array | string): void; readonly headersSent: boolean }
  export interface Server { on(e: "connection", f: (s: Socket) => void): this; listen(port: number, host: string, f: () => void): this; listen(port: number, host: string, backlog: number, f: () => void): this; close(f?: () => void): this; closeAllConnections(): void; address(): { port: number } }
  export interface Asking { on(e: "timeout", f: () => void): this; on(e: "error", f: (e: Error) => void): this; end(b?: Uint8Array): void; destroy(): void }
  export type AskOptions = { method: string; headers: Record<string, string>; timeout: number; lookup: (h: string, o: { all?: boolean }, done: (e: Error | null, a: string | { address: string; family: number }[], f?: number) => void) => void };
  export function createServer(f: (q: Incoming, a: Outgoing) => void): Server; export function request(u: URL, o: AskOptions, f: (r: Incoming) => void): Asking;
}
declare module "node:worker_threads" { export class Worker { constructor(at: URL | string, o?: { eval?: boolean; workerData?: unknown }); on(n: "message", f: (x: unknown) => void): this; on(n: "error", f: (e: Error) => void): this; postMessage(x: unknown): void; terminate(): Promise<number>; unref(): void } export const parentPort: { on(n: "message", f: (x: unknown) => void): void; postMessage(x: unknown): void } | null; }
declare module "node:https" { export { request } from "node:http"; }
declare module "node:vm" { export function runInNewContext(code: string, x: Record<string, unknown>): unknown; }
