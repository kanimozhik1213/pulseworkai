const express = require("express");
const router = express.Router();

const {
  generateResponse,
  chatWithAI,
} = require("../controller/aiController");

const { protect } = require("../middleware/authMiddleware");

router.post("/summarize", protect, generateResponse);
router.post("/chat", protect, chatWithAI);

module.exports = router;