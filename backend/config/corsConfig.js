const cors = require("cors");

const corsconfig = cors({
    origin: "https://pulseworkai-final.onrender.com",
    methods: ["GET", "POST", "PUT", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"]
});

module.exports = corsconfig;