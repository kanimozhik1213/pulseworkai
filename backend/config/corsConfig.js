
const cors = require("cors");

const allowedOrigins = [
    process.env.FRONTEND_URL,
].filter(Boolean);

const corsconfig = cors({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }

        return callback(
            new Error("Not allowed by CORS: " + origin)
        );
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
});

module.exports = corsconfig;
