import { randomUUID as uuidv4 } from 'crypto';
import { BadRequestError, ConflictError, NotFoundError } from '../lib/errors';
import { store } from '../store/inMemoryStore';
import { StockReservationRecord } from '../store/types';

export const inventoryService = {
  async reserveStock(params: {
    variantId: string;
    quantity: number;
    idempotencyKey: string;
    orderId?: string;
    cartId?: string;
    ttlMinutes?: number;
  }): Promise<StockReservationRecord> {
    if (params.quantity <= 0 || !Number.isInteger(params.quantity)) {
      throw new BadRequestError('Quantity must be a positive integer');
    }

    return store.withLock(`variant:${params.variantId}`, async () => {
      // Idempotency check
      const existing = store.reservations.find((r) => r.idempotencyKey === params.idempotencyKey);
      if (existing) {
        return existing;
      }

      const inv = store.inventories.find((i) => i.variantId === params.variantId);
      if (!inv) {
        throw new NotFoundError(`Inventory not found for variant ${params.variantId}`);
      }

      const available = inv.onHand - inv.reserved;
      if (available < params.quantity) {
        throw new ConflictError('Insufficient available stock for reservation', {
          variantId: params.variantId,
          requested: params.quantity,
          available,
        });
      }

      inv.reserved += params.quantity;
      inv.version += 1;

      const reservation: StockReservationRecord = {
        id: uuidv4(),
        inventoryId: inv.id,
        orderId: params.orderId,
        cartId: params.cartId,
        quantity: params.quantity,
        status: 'ACTIVE',
        idempotencyKey: params.idempotencyKey,
        expiresAt: new Date(Date.now() + (params.ttlMinutes ?? 15) * 60_000),
        createdAt: new Date(),
      };

      store.reservations.push(reservation);
      store.stockLedger.push({
        id: uuidv4(),
        inventoryId: inv.id,
        movementType: 'RESERVE',
        quantityDelta: -params.quantity,
        idempotencyKey: `ledger-reserve-${params.idempotencyKey}`,
        referenceId: reservation.id,
        note: `Reserved for ${params.orderId || params.cartId || 'checkout'}`,
        createdAt: new Date(),
      });

      return reservation;
    });
  },

  async releaseReservation(reservationId: string, idempotencyKey: string): Promise<StockReservationRecord> {
    const resv = store.reservations.find((r) => r.id === reservationId);
    if (!resv) throw new NotFoundError('Reservation not found');

    const inv = store.inventories.find((i) => i.id === resv.inventoryId);
    if (!inv) throw new NotFoundError('Inventory not found');

    return store.withLock(`variant:${inv.variantId}`, async () => {
      if (resv.status === 'RELEASED' || resv.status === 'EXPIRED') {
        return resv;
      }
      if (resv.status === 'COMMITTED') {
        throw new ConflictError('Cannot release an already committed reservation');
      }

      const ledgerExists = store.stockLedger.some((l) => l.idempotencyKey === `ledger-release-${idempotencyKey}`);
      if (!ledgerExists) {
        inv.reserved = Math.max(0, inv.reserved - resv.quantity);
        inv.version += 1;
        resv.status = 'RELEASED';
        store.stockLedger.push({
          id: uuidv4(),
          inventoryId: inv.id,
          movementType: 'RELEASE',
          quantityDelta: resv.quantity,
          idempotencyKey: `ledger-release-${idempotencyKey}`,
          referenceId: resv.id,
          note: 'Reservation released',
          createdAt: new Date(),
        });
      }
      return resv;
    });
  },

  async commitReservation(reservationId: string, idempotencyKey: string): Promise<StockReservationRecord> {
    const resv = store.reservations.find((r) => r.id === reservationId);
    if (!resv) throw new NotFoundError('Reservation not found');

    const inv = store.inventories.find((i) => i.id === resv.inventoryId);
    if (!inv) throw new NotFoundError('Inventory not found');

    return store.withLock(`variant:${inv.variantId}`, async () => {
      if (resv.status === 'COMMITTED') return resv;
      if (resv.status !== 'ACTIVE') {
        throw new ConflictError(`Cannot commit reservation in status ${resv.status}`);
      }

      inv.reserved = Math.max(0, inv.reserved - resv.quantity);
      inv.onHand = Math.max(0, inv.onHand - resv.quantity);
      inv.version += 1;
      resv.status = 'COMMITTED';

      store.stockLedger.push({
        id: uuidv4(),
        inventoryId: inv.id,
        movementType: 'COMMIT',
        quantityDelta: -resv.quantity,
        idempotencyKey: `ledger-commit-${idempotencyKey}`,
        referenceId: resv.id,
        note: 'Reservation committed on payment capture',
        createdAt: new Date(),
      });
      return resv;
    });
  },

  async expireStaleReservations(now = new Date()): Promise<number> {
    let releasedCount = 0;
    const stale = store.reservations.filter((r) => r.status === 'ACTIVE' && r.expiresAt <= now);
    for (const r of stale) {
      await this.releaseReservation(r.id, `expire-${r.id}`);
      r.status = 'EXPIRED';
      releasedCount += 1;
    }
    return releasedCount;
  },

  async restock(inventoryId: string, quantity: number, idempotencyKey: string, note?: string) {
    if (quantity <= 0 || !Number.isInteger(quantity)) {
      throw new BadRequestError('Restock quantity must be a positive integer');
    }
    const inv = store.inventories.find((i) => i.id === inventoryId);
    if (!inv) throw new NotFoundError('Inventory record not found');

    return store.withLock(`variant:${inv.variantId}`, async () => {
      const existingLedger = store.stockLedger.find((l) => l.idempotencyKey === idempotencyKey);
      if (existingLedger) return inv;

      inv.onHand += quantity;
      inv.version += 1;
      store.stockLedger.push({
        id: uuidv4(),
        inventoryId: inv.id,
        movementType: 'RESTOCK',
        quantityDelta: quantity,
        idempotencyKey,
        note: note || 'Manual restock',
        createdAt: new Date(),
      });
      return inv;
    });
  },
};
