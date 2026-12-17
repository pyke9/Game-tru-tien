import fs from 'node:fs';
import path from 'node:path';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
const ORDER: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

export interface Logger {
  debug(msg: string, data?: unknown): void;
  info(msg: string, data?: unknown): void;
  warn(msg: string, data?: unknown): void;
  error(msg: string, data?: unknown): void;
  child(scope: string): Logger;
  close(): void;
}

export interface LoggerOptions {
  level?: LogLevel;
  /** Ghi thêm ra file. Bỏ trống để chỉ in ra console. */
  file?: string;
  console?: boolean;
}

/** Log có dấu thời gian và phạm vi, in ra console và ghi vào file logs/server.log. */
export function createLogger(opts: LoggerOptions = {}): Logger {
  const min = ORDER[opts.level ?? 'info'];
  let stream: fs.WriteStream | null = null;
  if (opts.file) {
    fs.mkdirSync(path.dirname(opts.file), { recursive: true });
    stream = fs.createWriteStream(opts.file, { flags: 'a' });
  }
  const useConsole = opts.console ?? true;

  const make = (scope: string): Logger => {
    const write = (level: LogLevel, msg: string, data?: unknown) => {
      if (ORDER[level] < min) return;
      const extra = data === undefined ? '' : ' ' + safeJson(data);
      const line = `${new Date().toISOString()} ${level.toUpperCase().padEnd(5)} [${scope}] ${msg}${extra}`;
      if (useConsole) (level === 'error' ? console.error : level === 'warn' ? console.warn : console.log)(line);
      stream?.write(line + '\n');
    };
    return {
      debug: (m, d) => write('debug', m, d),
      info: (m, d) => write('info', m, d),
      warn: (m, d) => write('warn', m, d),
      error: (m, d) => write('error', m, d),
      child: (s) => make(`${scope}:${s}`),
      close: () => stream?.end(),
    };
  };
  return make('server');
}

function safeJson(v: unknown): string {
  if (v instanceof Error) return JSON.stringify({ error: v.message, stack: v.stack });
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}
