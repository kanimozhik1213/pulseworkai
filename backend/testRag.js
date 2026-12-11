
require("dotenv").config({
  path: require("path").join(__dirname, "upload", ".env"),
});

const {
  getIndex,
  createEmbedding,
} = require("./services/projectReportRagService");

async function testRag() {
  let testId = `rag-test-${Date.now()}`;

  try {
    console.log("1. Connecting to Pinecone...");

    const index = await getIndex();

    console.log("Pinecone connection successful!");

    console.log("2. Generating Gemini embedding...");

    const embedding = await createEmbedding(
      "PulseWorks is a project management application.",
      "RETRIEVAL_DOCUMENT"
    );

    console.log("Embedding generated!");
    console.log("Embedding dimensions:", embedding.length);

    console.log("3. Saving test vector in Pinecone...");

    await index.upsert({
      records: [
        {
          id: testId,
          values: embedding,
          metadata: {
            projectId: "test-project",
            reportId: "test-report",
            text: "PulseWorks is a project management application.",
          },
        },
      ],
    });

    console.log("Test vector saved!");

    console.log("4. Searching Pinecone...");

    const result = await index.query({
      vector: embedding,
      topK: 1,
      filter: {
        projectId: { $eq: "test-project" },
        reportId: { $eq: "test-report" },
      },
      includeMetadata: true,
    });

    console.log(
      "Search result:",
      result.matches?.[0]?.metadata?.text || "No match found"
    );

    console.log("5. Removing test vector...");

    await index.deleteOne({
      id: testId,
    });

    console.log("Test vector deleted!");
    console.log("RAG service test completed successfully!");
  } catch (error) {
    console.error("RAG test failed:", error);
  }
}

testRag();
