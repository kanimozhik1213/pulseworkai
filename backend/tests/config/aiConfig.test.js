const { getAI, model } = require("../../config/aiConfig");

describe("aiConfig Gemini REST client", () => {
  const originalApiKey = process.env.GEMINI_API_KEY;
  const originalFetch = global.fetch;

  beforeEach(() => {
    process.env.GEMINI_API_KEY = "test-gemini-key";
    global.fetch = jest.fn();
  });

  afterEach(() => {
    if (originalApiKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalApiKey;
    }
    global.fetch = originalFetch;
  });

  test("throws when GEMINI_API_KEY is missing", async () => {
    delete process.env.GEMINI_API_KEY;
    await expect(getAI()).rejects.toThrow("GEMINI_API_KEY is missing");
  });

  test("generateContent posts payload and extracts response text", async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [{ text: "Hello " }, { text: "world" }],
            },
          },
        ],
      }),
    });

    const ai = await getAI();
    const res = await ai.models.generateContent({
      model,
      contents: "Summarize task",
      config: { temperature: 0.2 },
    });

    expect(res).toEqual({ text: "Hello world" });
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining(`:generateContent`),
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "x-goog-api-key": "test-gemini-key",
        }),
      })
    );
  });

  test("embedContent posts payload and returns embeddings array", async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        embedding: { values: [0.1, 0.2, 0.3] },
      }),
    });

    const ai = await getAI();
    const res = await ai.models.embedContent({
      model: "gemini-embedding-001",
      contents: "Sample report text",
      config: {
        taskType: "RETRIEVAL_DOCUMENT",
        outputDimensionality: 3,
      },
    });

    expect(res).toEqual({
      embeddings: [{ values: [0.1, 0.2, 0.3] }],
    });

    const [url, options] = global.fetch.mock.calls[0];
    expect(url).toContain("models/gemini-embedding-001:embedContent");
    expect(JSON.parse(options.body)).toEqual({
      model: "models/gemini-embedding-001",
      content: { parts: [{ text: "Sample report text" }] },
      taskType: "RETRIEVAL_DOCUMENT",
      outputDimensionality: 3,
    });
  });

  test("throws API error message when response is not ok", async () => {
    global.fetch.mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({ error: { message: "Invalid model" } }),
    });

    const ai = await getAI();
    await expect(
      ai.models.generateContent({ model: "bad-model", contents: "hi" })
    ).rejects.toThrow("Invalid model");
  });
});
