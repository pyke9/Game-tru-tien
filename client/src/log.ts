/**
 * Log phía client. Bật log debug: thêm ?debug vào URL hoặc chạy
 * localStorage.setItem('vtl.debug', '1') trong console.
 */

const debugOn =
  new URLSearchParams(location.search).has('debug') || localStorage.getItem('vtl.debug') === '1';

export interface ClientLogger {
  debug(...args: unknown[]): void;
  info(...args: unknown[]): void;
  warn(...args: unknown[]): void;
  error(...args: unknown[]): void;
}

export function createLogger(scope: string): ClientLogger {
  const tag = `[${scope}]`;
  return {
    debug: (...a) => debugOn && console.debug(tag, ...a),
    info: (...a) => console.info(tag, ...a),
    warn: (...a) => console.warn(tag, ...a),
    error: (...a) => console.error(tag, ...a),
  };
}
