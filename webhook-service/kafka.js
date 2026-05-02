const { Kafka } = require('kafkajs');
require('dotenv').config({ path: '../.env' });

const kafka = new Kafka({
  clientId: 'webhook-service',
  brokers: [process.env.KAFKA_BROKER || 'localhost:9092'],
  retry: { retries: 5 },
});

const producer = kafka.producer();

const connectProducer = async () => {
  await producer.connect();
  console.log('[Kafka] ✅ Producer connected');
};

const publishEvent = async (event) => {
  await producer.send({
    topic: process.env.KAFKA_TOPIC || 'raw_events',
    messages: [{ key: event.id, value: JSON.stringify(event) }],
  });
  console.log(`[Kafka] 📤 Published → type=${event.type} id=${event.id}`);
};

module.exports = { connectProducer, publishEvent };
