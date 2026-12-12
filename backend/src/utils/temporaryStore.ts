import prisma from "../lib/prisma";
import type { InputJsonValue } from "../generated/prisma/internal/prismaNamespace";

/**
 * Single-use, expiring values (OAuth state), kept in Postgres so every
 * Worker isolate sees the same data. `consume` deletes the row, so a value can be used once.
 */
export class TemporaryStore<T extends InputJsonValue> {
  constructor(private readonly namespace: string) {}

  private key(key: string): string {
    return `${this.namespace}:${key}`;
  }

  async set(key: string, value: T, ttlMs: number): Promise<void> {
    const now = new Date();
    await prisma.authChallenge.deleteMany({ where: { expiresAt: { lt: now } } });
    await prisma.authChallenge.create({
      data: {
        key: this.key(key),
        payload: value,
        expiresAt: new Date(now.getTime() + ttlMs),
      },
    });
  }

  async consume(key: string): Promise<T | null> {
    const deleted = await prisma.authChallenge
      .delete({ where: { key: this.key(key) } })
      .catch(() => null);

    if (!deleted || deleted.expiresAt.getTime() < Date.now()) {
      return null;
    }

    return deleted.payload as T;
  }
}
