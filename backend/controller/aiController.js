
const aiConfig = require("../config/aiConfig");

// ==========================================
// 1. AI TASK SUMMARIZER (Existing feature)
// ==========================================

const generateResponse = async (req, res) => {
  try {
    const { prompt } = req.body;

    if (typeof prompt !== "string" || !prompt.trim()) {
      return res.status(400).json({
        success: false,
        message: "Task description is required.",
      });
    }

    if (prompt.trim().length > 5000) {
      return res.status(400).json({
        success: false,
        message: "Task description must be under 5000 characters.",
      });
    }

    const summaryPrompt = `
You are an AI task summarizer for PulseWorks AI.

Summarize the task description in 2 to 3 sentences.

Instructions:
- Use simple and clear English.
- Include only important information.
- Do not invent details.
- Keep the original meaning.
- Return only the summary.

Task Description:
${prompt.trim()}
`;

    const ai = await aiConfig.getAI();

    const response = await ai.models.generateContent({
      model: aiConfig.model,
      contents: summaryPrompt,
    });

    const generatedText = response.text;

    if (!generatedText || !generatedText.trim()) {
      return res.status(502).json({
        success: false,
        message: "AI returned an empty response.",
      });
    }

    return res.status(200).json({
      success: true,
      response: generatedText.trim(),
    });

  } catch (error) {
    console.error("AI generation error:", error.message);

    const isMissingKey = !process.env.GEMINI_API_KEY;
    return res.status(500).json({
      success: false,
      message: isMissingKey
        ? "GEMINI_API_KEY is missing in backend environment."
        : "Failed to generate task summary. Please try again.",
    });
  }
};


// ==========================================
// 2. PULSEWORKS AI CHATBOT
// ==========================================

const chatWithAI = async (req, res) => {
  try {
    const { message, history = [] } = req.body;

    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: "Please enter a message.",
      });
    }

    if (message.trim().length > 3000) {
      return res.status(400).json({
        success: false,
        message: "Message must be under 3000 characters.",
      });
    }

    // Keep only recent, valid conversation messages
    const safeHistory = Array.isArray(history)
      ? history
          .filter(
            (item) =>
              item &&
              ["user", "assistant"].includes(item.role) &&
              typeof item.content === "string"
          )
          .slice(-10)
      : [];

    const conversation = safeHistory
      .map((item) => {
        const role = item.role === "user" ? "User" : "Assistant";
        return `${role}: ${item.content.slice(0, 2000)}`;
      })
      .join("\n");

    const chatPrompt = `
You are PulseWorks AI, a friendly and helpful AI productivity assistant.

Your responsibilities:
- Help users understand task management.
- Give productivity suggestions.
- Explain teamwork and work organization.
- Help with employee and project management questions.
- Answer general questions politely.
- Use simple, clear English.
- Keep answers useful and easy to understand.
- Never claim to perform actions inside the application.
- Never reveal passwords, API keys, JWT tokens, or private information.

Previous conversation:
${conversation || "No previous conversation."}

Current user message:
${message.trim()}

Reply helpfully to the user:
`;

    const ai = await aiConfig.getAI();

    const response = await ai.models.generateContent({
      model: aiConfig.model,
      contents: chatPrompt,
    });

    const generatedText = response.text;

    if (!generatedText || !generatedText.trim()) {
      return res.status(502).json({
        success: false,
        message: "AI returned an empty response.",
      });
    }

    return res.status(200).json({
      success: true,
      response: generatedText.trim(),
    });

  } catch (error) {
    console.error("AI Chat Error:", error.message);

    const isMissingKey = !process.env.GEMINI_API_KEY;
    return res.status(500).json({
      success: false,
      message: isMissingKey
        ? "GEMINI_API_KEY is missing in backend environment."
        : "AI assistant could not generate a response. Please try again.",
    });
  }
};


// ==========================================
// EXPORT BOTH FUNCTIONS
// ==========================================

module.exports = {
  generateResponse,
  chatWithAI,
};
