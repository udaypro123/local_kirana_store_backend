import mongoose from 'mongoose';

const RETRY_DELAY_MS = Number(process.env.MONGODB_RETRY_DELAY_MS || 5000);
const MAX_RETRIES = Number(process.env.MONGODB_MAX_RETRIES || 0); // 0 = infinite retries

let retries = 0;

const connectDB = async () => {
  try {
    if (!process.env.MONGODB_URI) {
      throw new Error('MONGODB_URI is missing in environment');
    }

    const conn = await mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 10000
    });

    retries = 0;
    console.log(`MongoDB connected: ${conn.connection.host}`);
  } catch (error) {
    retries += 1;
    console.error(`MongoDB connection error (attempt ${retries}): ${error.message}`);

    if (error.message.includes('whitelist') || error.message.includes('IP')) {
      console.error('Atlas likely blocked this IP. Add your current IP in Atlas Network Access.');
    }

    if (MAX_RETRIES > 0 && retries >= MAX_RETRIES) {
      console.error(`Reached max retries (${MAX_RETRIES}). Exiting process.`);
      process.exit(1);
    }

    console.log(`Retrying MongoDB connection in ${RETRY_DELAY_MS / 1000}s...`);
    setTimeout(connectDB, RETRY_DELAY_MS);
  }
};

export default connectDB;
