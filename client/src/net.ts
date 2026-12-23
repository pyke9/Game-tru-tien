import type { ClientMessage, ServerMessage } from '../../shared/protocol';
import { createLogger } from './log';

const log = createLogger('net');

type Handler<T extends ServerMessage['t']> = (msg: Extract<ServerMessage, { t: T }>) => void;

/** Kết nối WebSocket tới server game, phân phối tin theo loại. */
export class Connection {
  private ws: WebSocket | null = null;
  private handlers = new Map<string, Set<(m: ServerMessage) => void>>();
  private closeHandlers = new Set<(reason: string) => void>();
  bytesIn = 0;
  bytesOut = 0;
  schedule?: Extract<ServerMessage, {t: 'bossSchedule'}>;
  private clockOffsets: number[] = [];

  constructor(readonly url: string) {}

  open(timeoutMs = 5000): Promise<void> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.url);
      this.ws = ws;
      const timer = setTimeout(() => {
        ws.close();
        reject(new Error(`Không kết nối được server ${this.url} (quá thời gian chờ).`));
      }, timeoutMs);
      ws.onopen = () => {
        clearTimeout(timer);
        log.info('Đã kết nối', this.url);
        resolve();
      };
      ws.onerror = () => {
        clearTimeout(timer);
        reject(new Error(`Không kết nối được server ${this.url}. Server đã chạy chưa?`));
      };
      ws.onmessage = (ev) => {
        this.bytesIn += (ev.data as string).length;
        let msg: ServerMessage;
        try {
          msg = JSON.parse(ev.data as string);
        } catch {
          log.warn('Tin nhắn hỏng từ server');
          return;
        }
        if (msg.t === 'bossSchedule') this.schedule = msg;
        if (msg.t === 'pong') this.recordClockSample(msg.c, msg.ms, Date.now());
        const set = this.handlers.get(msg.t);
        if (set) for (const h of set) h(msg);
      };
      ws.onclose = (ev) => {
        log.info('Mất kết nối', ev.code, ev.reason);
        for (const h of this.closeHandlers) h(ev.reason || `mã ${ev.code}`);
      };
    });
  }

  on<T extends ServerMessage['t']>(type: T, fn: Handler<T>): () => void {
    let set = this.handlers.get(type);
    if (!set) this.handlers.set(type, (set = new Set()));
    set.add(fn as (m: ServerMessage) => void);
    return () => set!.delete(fn as (m: ServerMessage) => void);
  }

  onClose(fn: (reason: string) => void): () => void {
    this.closeHandlers.add(fn);
    return () => this.closeHandlers.delete(fn);
  }

  /** Chờ tin đầu tiên thuộc một trong các loại cho trước. */
  waitFor<T extends ServerMessage['t']>(types: T[], timeoutMs = 5000): Promise<Extract<ServerMessage, { t: T }>> {
    return new Promise((resolve, reject) => {
      const offs: (() => void)[] = [];
      const done = () => offs.forEach((f) => f());
      const timer = setTimeout(() => {
        done();
        reject(new Error('Server không phản hồi.'));
      }, timeoutMs);
      for (const t of types) {
        offs.push(
          this.on(t, (m) => {
            clearTimeout(timer);
            done();
            resolve(m);
          }),
        );
      }
    });
  }

  send(msg: ClientMessage): void {
    if (this.ws?.readyState !== WebSocket.OPEN) return;
    const data = JSON.stringify(msg);
    this.bytesOut += data.length;
    this.ws.send(data);
  }

  /** Thời gian server ước lượng (ms Unix), offset là trung vị tối đa 5 mẫu ping có bù nửa RTT. */
  serverNow(): number {
    if (this.clockOffsets.length === 0) return Date.now();
    const sorted = [...this.clockOffsets].sort((a, b) => a - b);
    return Date.now() + sorted[Math.floor(sorted.length / 2)];
  }

  private recordClockSample(clientSentMs: number, serverMs: number, receivedMs: number): void {
    if (!(Number.isFinite(clientSentMs) && Number.isFinite(serverMs))) return;
    const midpoint = clientSentMs + Math.max(0, receivedMs - clientSentMs) * 0.5;
    this.clockOffsets.push(serverMs - midpoint);
    if (this.clockOffsets.length > 5) this.clockOffsets.shift();
  }

  close(): void {
    this.ws?.close();
  }
}
