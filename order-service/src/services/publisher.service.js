// Publishes events to RabbitMQ. Only used for the "order.completed" event.
const amqp = require('amqplib');

const RABBITMQ_URL = process.env.RABBITMQ_URL || 'amqp://localhost';
const QUEUE = 'order.completed';

let channel = null;
let pending = [];
let publishing = false;

async function flushPending() {
  if (publishing || !channel) return;
  publishing = true;
  try {
    while (channel && pending.length) {
      const activeChannel = channel;
      const entry = pending[0];
      try {
        await new Promise((resolve, reject) => {
          activeChannel.sendToQueue(QUEUE, Buffer.from(JSON.stringify(entry.event)), {
            persistent: true,
            contentType: 'application/json',
          }, (err) => err ? reject(err) : resolve());
        });
        if (pending[0] === entry) pending.shift();
        entry.resolve();
      } catch (err) {
        console.error('[order] could not publish order.completed; will retry after RabbitMQ reconnects:', err.message);
        break;
      }
    }
  } finally {
    publishing = false;
  }
}

async function connect() {
  for (;;) {
    try {
      const conn = await amqp.connect(RABBITMQ_URL);
      conn.on('close', () => {
        console.error('[order] RabbitMQ connection closed, reconnecting');
        channel = null;
        connect();
      });
      conn.on('error', () => {});
      channel = await conn.createConfirmChannel();
      await channel.assertQueue(QUEUE, { durable: true });
      console.log('[order] connected to RabbitMQ');
      flushPending();
      return;
    } catch (err) {
      console.error('[order] RabbitMQ not ready, retrying in 3s');
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

function publishOrderCompleted(event) {
  return new Promise((resolve, reject) => {
    const entry = { event, resolve, reject };
    pending.push(entry);
    flushPending();
    const timer = setTimeout(() => {
      reject(new Error('RabbitMQ is unavailable; notification event remains queued for retry'));
    }, 10000);
    const finish = entry.resolve;
    entry.resolve = () => {
      clearTimeout(timer);
      finish();
    };
  });
}

module.exports = { connect, publishOrderCompleted };
