import test from 'node:test';
import assert from 'node:assert/strict';
import { OperationError, runIdempotentOperation } from '../worker/idempotency.js';
import { validateStockDeductions } from '../worker/index.js';

class MockD1 {
  locks = new Map();
  records = new Map();
  effects = [];

  prepare(sql) {
    const db = this;
    return {
      values: [],
      bind(...values) {
        this.values = values;
        return this;
      },
      async run() {
        return db.execute(sql, this.values);
      },
      async first() {
        const [userId, idempotencyKey] = this.values;
        return db.records.get(`${userId}:${idempotencyKey}`) || null;
      }
    };
  }

  async batch(statements) {
    const snapshot = {
      locks: new Map(this.locks),
      records: new Map(this.records),
      effects: [...this.effects]
    };
    try {
      for (const statement of statements) {
        await statement.run();
        if (this.failBatch) {
          this.failBatch = false;
          throw new Error('transaction failed');
        }
      }
    } catch (error) {
      this.locks = snapshot.locks;
      this.records = snapshot.records;
      this.effects = snapshot.effects;
      throw error;
    }
  }

  async execute(sql, values) {
    if (sql.includes('INSERT INTO operation_locks')) {
      const [key, ownerId, expiresAt, now] = values;
      const current = this.locks.get(key);
      if (current && current.expiresAt > now) return { meta: { changes: 0 } };
      this.locks.set(key, { ownerId, expiresAt });
      return { meta: { changes: 1 } };
    }
    if (sql.includes('DELETE FROM operation_locks')) {
      const [key, ownerId] = values;
      if (this.locks.get(key)?.ownerId === ownerId) this.locks.delete(key);
      return { meta: { changes: 1 } };
    }
    if (sql.includes('INSERT INTO idempotency_records')) {
      const [idempotencyKey, userId, endpoint, requestHash, statusCode, responseJson] = values;
      this.records.set(`${userId}:${idempotencyKey}`, {
        idempotency_key: idempotencyKey,
        user_id: userId,
        endpoint,
        request_hash: requestHash,
        status_code: statusCode,
        response_json: responseJson
      });
      return { meta: { changes: 1 } };
    }
    if (sql.includes('INSERT INTO test_effects')) {
      this.effects.push(values[0]);
      return { meta: { changes: 1 } };
    }
    throw new Error(`Unsupported mock query: ${sql}`);
  }
}

const operation = (db, overrides = {}) => runIdempotentOperation(db, {
  idempotencyKey: 'checkout-key-0001',
  userId: 'user-1',
  endpoint: '/api/pos/checkout',
  payload: { transaction: { id: 'tx-1', total: 2500 } },
  execute: async () => ({
    statements: [db.prepare('INSERT INTO test_effects (value) VALUES (?)').bind('committed')],
    body: { ok: true, transactionId: 'tx-1' }
  }),
  ...overrides
});

test('idempotency replays the original response without repeating side effects', async () => {
  const db = new MockD1();
  let executions = 0;
  const options = {
    idempotencyKey: 'checkout-key-0001',
    userId: 'user-1',
    endpoint: '/api/pos/checkout',
    payload: { transaction: { id: 'tx-1', total: 2500 } },
    execute: async () => {
      executions += 1;
      return {
        statements: [db.prepare('INSERT INTO test_effects (value) VALUES (?)').bind('committed')],
        body: { ok: true, transactionId: 'tx-1' }
      };
    }
  };

  const first = await runIdempotentOperation(db, options);
  const replay = await runIdempotentOperation(db, options);

  assert.equal(first.replayed, false);
  assert.equal(replay.replayed, true);
  assert.deepEqual(replay.body, first.body);
  assert.equal(executions, 1);
  assert.deepEqual(db.effects, ['committed']);
});

test('reusing an idempotency key for a different payload is rejected', async () => {
  const db = new MockD1();
  await operation(db);

  await assert.rejects(
    runIdempotentOperation(db, {
      idempotencyKey: 'checkout-key-0001',
      userId: 'user-1',
      endpoint: '/api/pos/checkout',
      payload: { transaction: { id: 'tx-1', total: 3000 } },
      execute: async () => ({ body: { ok: true } })
    }),
    (error) => error instanceof OperationError && error.status === 409
  );
  assert.deepEqual(db.effects, ['committed']);
});

test('concurrent operations cannot acquire the same lock', async () => {
  const db = new MockD1();
  let signalStarted;
  const started = new Promise((resolve) => { signalStarted = resolve; });
  let releaseExecution;
  const waitForRelease = new Promise((resolve) => { releaseExecution = resolve; });
  const first = runIdempotentOperation(db, {
    idempotencyKey: 'checkout-key-0001',
    userId: 'user-1',
    endpoint: '/api/pos/checkout',
    payload: { id: 'tx-1' },
    execute: async () => {
      signalStarted();
      await waitForRelease;
      return { body: { ok: true } };
    }
  });

  await started;
  await assert.rejects(operation(db), (error) => error instanceof OperationError && error.status === 409);
  releaseExecution();
  await first;
  assert.equal(db.locks.size, 0);
});

test('failed atomic batch does not persist the idempotency result', async () => {
  const db = new MockD1();
  db.failBatch = true;

  await assert.rejects(operation(db), /transaction failed/);
  assert.equal(db.records.size, 0);
  assert.deepEqual(db.effects, []);
});

test('stock validation aggregates duplicate deductions before allowing checkout', async () => {
  const db = {
    prepare(sql) {
      return {
        bind(...values) {
          this.values = values;
          return this;
        },
        async first() {
          if (sql.includes('FROM products')) return { current_stock: 5 };
          if (sql.includes('FROM batches')) return { remaining_qty: 5 };
          return { qty: 5 };
        }
      };
    }
  };
  const deductions = [
    { productId: 'prd-1', qty: 3, batchDeductions: [{ batchId: 'batch-1', qty: 3 }] },
    { productId: 'prd-1', qty: 3, batchDeductions: [{ batchId: 'batch-1', qty: 3 }] }
  ];

  await assert.rejects(
    validateStockDeductions(db, deductions),
    (error) => error instanceof OperationError && error.status === 409
  );
});

test('stock validation prevents deducting a batch from another product', async () => {
  const db = {
    prepare(sql) {
      return {
        bind(...values) {
          this.values = values;
          return this;
        },
        async first() {
          if (sql.includes('FROM products')) return { current_stock: 10 };
          if (sql.includes('FROM batches')) return { product_id: 'prd-other', remaining_qty: 10 };
          return { qty: 10 };
        }
      };
    }
  };

  await assert.rejects(
    validateStockDeductions(db, [{
      productId: 'prd-1',
      qty: 2,
      batchDeductions: [{ batchId: 'batch-other-product', qty: 2 }]
    }]),
    (error) => error instanceof OperationError && error.status === 409
  );
});
