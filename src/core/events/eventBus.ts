/**
 * @file eventBus.ts
 * @description Minimal string-keyed pub/sub event bus returning unsubscribe handles
 * @author Tomi-Tom
 */

type Handler<T = unknown> = (data: T) => void;

export class EventBus {
  private listeners = new Map<string, Set<Handler>>();

  on<T>(event: string, handler: Handler<T>): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    const handlers = this.listeners.get(event) as Set<Handler>;
    handlers.add(handler as Handler);
    return () => handlers.delete(handler as Handler);
  }

  emit<T>(event: string, data: T): void {
    const handlers = this.listeners.get(event);
    if (!handlers) return;
    for (const handler of handlers) {
      handler(data);
    }
  }

  clear(): void {
    this.listeners.clear();
  }
}
