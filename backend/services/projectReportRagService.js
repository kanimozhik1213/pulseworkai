
const { Pinecone } = require("@pinecone-database/pinecone");
const { getAI } = require("../config/aiConfig");

const DIMENSION = Number(
  process.env.PINECONE_INDEX_DIMENSION || 768
);

const INDEX_NAME =
  process.env.PINECONE_INDEX_NAME ||
  "pulseworks-project-reports";

const EMBEDDING_MODEL =
  process.env.GEMINI_EMBEDDING_MODEL ||
  "gemini-embedding-001";

const NAMESPACE = "project-reports";

let pineconeClient = null;
let indexPromise = null;

const getPinecone = () => {
  if (!process.env.PINECONE_API_KEY) {
    throw new Error(
      "PINECONE_API_KEY is missing from backend environment variables."
    );
  }

  if (!INDEX_NAME) {
    throw new Error(
      "PINECONE_INDEX_NAME is missing from backend environment variables."
    );
  }

  if (!Number.isFinite(DIMENSION) || DIMENSION <= 0) {
    throw new Error(
      "PINECONE_INDEX_DIMENSION must be a positive number."
    );
  }

  if (!pineconeClient) {
    pineconeClient = new Pinecone({
      apiKey: process.env.PINECONE_API_KEY,
    });
  }

  return pineconeClient;
};

// Connect to the existing Pinecone index
const getIndex = async () => {
  if (!indexPromise) {
    indexPromise = (async () => {
      const pc = getPinecone();

      const description = await pc.indexes.describe(INDEX_NAME);

      if (
        description.dimension &&
        description.dimension !== DIMENSION
      ) {
        throw new Error(
          `Pinecone dimension mismatch. Index: ${description.dimension}, configured: ${DIMENSION}`
        );
      }

      return pc.index({
        name: INDEX_NAME,
        namespace: NAMESPACE,
      });
    })().catch((error) => {
      indexPromise = null;
      throw error;
    });
  }

  return indexPromise;
};

// Split report text into overlapping chunks
const chunkText = (text, chunkSize = 1200, overlap = 200) => {
  const cleanText = String(text || "")
    .replace(/\r/g, "")
    .replace(/[ \t]+/g, " ")
    .trim();

  if (!cleanText) return [];

  const chunks = [];
  let start = 0;

  while (start < cleanText.length) {
    let end = Math.min(start + chunkSize, cleanText.length);

    if (end < cleanText.length) {
      const paragraphBreak = cleanText.lastIndexOf("\n", end);
      const sentenceBreak = cleanText.lastIndexOf(". ", end);

      const preferredBreak = Math.max(
        paragraphBreak,
        sentenceBreak
      );

      if (preferredBreak > start + chunkSize * 0.6) {
        end = preferredBreak + 1;
      }
    }

    const chunk = cleanText.slice(start, end).trim();

    if (chunk) {
      chunks.push(chunk);
    }

    if (end >= cleanText.length) break;

    start = Math.max(end - overlap, start + 1);
  }

  return chunks;
};

// Generate an embedding using Gemini
const createEmbedding = async (text, taskType) => {
  if (!text || typeof text !== "string") {
    throw new Error("Text is required to generate an embedding.");
  }

  const ai = await getAI();

  const response = await ai.models.embedContent({
    model: EMBEDDING_MODEL,
    contents: text,
    config: {
      taskType,
      outputDimensionality: DIMENSION,
    },
  });

  const values = response?.embeddings?.[0]?.values;

  if (!Array.isArray(values) || values.length !== DIMENSION) {
    throw new Error(
      `Invalid Gemini embedding. Expected ${DIMENSION} dimensions.`
    );
  }

  return values;
};

// Store report chunks and embeddings in Pinecone
const storeReportInPinecone = async ({
  projectId,
  reportId,
  reportName,
  text,
}) => {
  const chunks = chunkText(text);

  if (!chunks.length) {
    throw new Error("No text chunks found in the report.");
  }

  const index = await getIndex();
  const batchSize = 10;
  let chunksStored = 0;

  for (let i = 0; i < chunks.length; i += batchSize) {
    const batch = chunks.slice(i, i + batchSize);

    const embeddings = await Promise.all(
      batch.map((chunk) =>
        createEmbedding(chunk, "RETRIEVAL_DOCUMENT")
      )
    );

    const records = batch.map((chunk, batchIndex) => {
      const chunkIndex = i + batchIndex;

      return {
        id: `${reportId}-${chunkIndex}`,
        values: embeddings[batchIndex],
        metadata: {
          projectId: String(projectId),
          reportId: String(reportId),
          reportName: String(reportName).slice(0, 500),
          chunkIndex,
          text: chunk,
        },
      };
    });

    await index.upsert({
      records,
    });

    chunksStored += records.length;
  }

  return { chunksStored };
};

// Retrieve relevant chunks for a user's question
const searchReportInPinecone = async ({
  projectId,
  reportId,
  question,
}) => {
  const index = await getIndex();

  const questionEmbedding = await createEmbedding(
    question,
    "RETRIEVAL_QUERY"
  );

  const result = await index.query({
    vector: questionEmbedding,
    topK: 6,
    filter: {
      projectId: { $eq: String(projectId) },
      reportId: { $eq: String(reportId) },
    },
    includeMetadata: true,
  });

  return (result.matches || [])
    .filter((match) => match.metadata?.text)
    .sort((a, b) => (b.score || 0) - (a.score || 0))
    .map((match) => ({
      text: match.metadata.text,
      score: match.score || 0,
      chunkIndex: match.metadata.chunkIndex,
    }));
};

// Delete vectors belonging to one report
const deleteReportVectors = async ({
  projectId,
  reportId,
}) => {
  const index = await getIndex();

  await index.deleteMany({
    filter: {
      projectId: { $eq: String(projectId) },
      reportId: { $eq: String(reportId) },
    },
  });
};

module.exports = {
  getIndex,
  createEmbedding,
  chunkText,
  storeReportInPinecone,
  searchReportInPinecone,
  deleteReportVectors,
};
