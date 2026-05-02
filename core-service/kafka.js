const { Kafka } = require('kafkajs');
require('dotenv').config({ path: '../.env' });

const kafka = new Kafka({
  clientId: 'core-service',
  brokers: [process.env.KAFKA_BROKER || 'localhost:9092'],
  retry: { retries: 5 },
});

const consumer = kafka.consumer({ groupId: 'core-service-group' });
const producer = kafka.producer(); // dùng để publish send_failed

const connectConsumer = async (onMessage) => {
  await consumer.connect();
  await producer.connect();

  await consumer.subscribe({
    topic: process.env.KAFKA_TOPIC || 'raw_events',
    fromBeginning: false,
  });

  // eachMessage đảm bảo xử lý tuần tự, không bỏ sót event dù traffic cao
  await consumer.run({
    eachMessage: async ({ message }) => {
      try {
        const event = JSON.parse(message.value.toString());
        await onMessage(event, producer);
      } catch (err) {
        console.error('[Kafka] ❌ Failed to process message:', err.message);
      }
    },
  });

  console.log(`[Kafka] ✅ Consumer listening on topic: ${process.env.KAFKA_TOPIC || 'raw_events'}`);
};

module.exports = { connectConsumer };
