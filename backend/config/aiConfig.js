
const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

const normalizeModelId = (requestedModel) =>
  String(requestedModel || model).replace(/^models\//, "");

const postGemini = async (requestedModel, action, payload) => {
  const modelId = normalizeModelId(requestedModel);
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      modelId
    )}:${action}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": process.env.GEMINI_API_KEY,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(60000),
    }
  );

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      data?.error?.message ||
        `Gemini API request failed with status ${response.status}.`
    );
  }

  return data;
};

const getAI = async () => {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY is missing from the environment.");
  }

  return {
    models: {
      generateContent: async ({
        model: requestedModel,
        contents,
        config = {},
      }) => {
        const data = await postGemini(requestedModel, "generateContent", {
          contents: [
            {
              role: "user",
              parts: [
                {
                  text:
                    typeof contents === "string" ? contents : String(contents),
                },
              ],
            },
          ],
          ...(Object.keys(config).length > 0
            ? { generationConfig: config }
            : {}),
        });

        const generatedText =
          data?.candidates?.[0]?.content?.parts
            ?.map((part) => part.text || "")
            .join("") || "";

        return {
          text: generatedText,
        };
      },

      embedContent: async ({
        model: requestedModel,
        contents,
        config = {},
      }) => {
        const modelId = normalizeModelId(requestedModel);
        const data = await postGemini(modelId, "embedContent", {
          model: `models/${modelId}`,
          content: {
            parts: [
              {
                text:
                  typeof contents === "string" ? contents : String(contents),
              },
            ],
          },
          ...(config.taskType ? { taskType: config.taskType } : {}),
          ...(config.outputDimensionality !== undefined
            ? { outputDimensionality: config.outputDimensionality }
            : {}),
        });

        return {
          embeddings: data?.embedding ? [data.embedding] : [],
        };
      },
    },
  };
};

module.exports = {
  getAI,
  model,
};
