
let aiClient = null;

const getAI = async () => {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error(
      "GEMINI_API_KEY is missing from the environment."
    );
  }

  if (!aiClient) {
    const { GoogleGenAI } = await import("@google/genai");

    aiClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
    });
  }

  return aiClient;
};

const model =
  process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

module.exports = {
  getAI,
  model,
};
