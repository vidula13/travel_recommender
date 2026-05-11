export type LogLevel = 'info' | 'warn' | 'error' | 'debug';

export interface LogContext {
  correlationId: string;
  memberId?: string;
  partnerId?: string;
  tool?: string;
  durationMs?: number;
}

interface LogEntry {
  level: LogLevel;
  message: string;
  timestamp: string;
  service: string;
  [key: string]: unknown;
}

export class Logger {
  private static readonly SERVICE = 'arrivia-travel-concierge';

  // Always write to stderr — stdout is reserved for MCP protocol messages
  private static write(entry: LogEntry): void {
    process.stderr.write(JSON.stringify(entry) + '\n');
  }

  static info(message: string, context: LogContext, data?: unknown): void {
    this.write({
      level: 'info',
      message,
      service: this.SERVICE,
      timestamp: new Date().toISOString(),
      ...context,
      ...(data ? { data } : {}),
    });
  }

  static warn(message: string, context: LogContext, data?: unknown): void {
    this.write({
      level: 'warn',
      message,
      service: this.SERVICE,
      timestamp: new Date().toISOString(),
      ...context,
      ...(data ? { data } : {}),
    });
  }

  static error(message: string, context: LogContext, error: unknown): void {
    this.write({
      level: 'error',
      message,
      service: this.SERVICE,
      timestamp: new Date().toISOString(),
      ...context,
      error: error instanceof Error ? {
        message: error.message,
        stack: error.stack,
      } : String(error),
    });
  }

  static debug(message: string, context: LogContext, data?: unknown): void {
    if (process.env.NODE_ENV === 'production') return;
    this.write({
      level: 'debug',
      message,
      service: this.SERVICE,
      timestamp: new Date().toISOString(),
      ...context,
      ...(data ? { data } : {}),
    });
  }
}

// Generate a short correlation ID for request tracing
export function generateCorrelationId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}