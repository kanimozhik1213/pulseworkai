
const mongoose = require("mongoose");

const connectDB = async () => {
  try {
    const mongoURI = process.env.MONGO_URI;

    if (!mongoURI) {
      throw new Error(
        "MONGO_URI is missing from environment variables."
      );
    }

    const conn = await mongoose.connect(mongoURI, {
      serverSelectionTimeoutMS: 10000,
    });

    console.log(
      `MongoDB connected: ${conn.connection.db.databaseName}`
    );

    return conn;
  } catch (error) {
    console.error(
      "Error connecting to MongoDB:",
      error.message
    );

    throw error;
  }
};

module.exports = connectDB;
