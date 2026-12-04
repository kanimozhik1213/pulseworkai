
const mongoose = require("mongoose");

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(
      "mongodb+srv://kanimozhik2025cys_db_user:4XhUO05PNOvXj0ME@employeetask.pdksxi4.mongodb.net",
      {
        serverSelectionTimeoutMS: 10000,
      }
    );

    console.log(
      `MongoDB connected: ${conn.connection.db.databaseName}`
    );
  } catch (error) {
    console.error("Error connecting to MongoDB:");
    console.error(error);
    process.exit(1);
  }
};

module.exports = connectDB;
