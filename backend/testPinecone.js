
require("dotenv").config({
  path: require("path").join(__dirname, "upload", ".env"),
});

const { Pinecone } = require("@pinecone-database/pinecone");

async function testPinecone() {
  try {
    if (!process.env.PINECONE_API_KEY) {
      throw new Error("PINECONE_API_KEY is missing from upload/.env");
    }

    const pc = new Pinecone({
      apiKey: process.env.PINECONE_API_KEY,
    });

    const indexName =
      process.env.PINECONE_INDEX_NAME ||
      "pulseworks-project-reports";

    const indexes = await pc.indexes.list();

    console.log("Pinecone connected successfully!");
    console.log(
      "Existing indexes:",
      (indexes.indexes || []).map((item) => item.name)
    );

    const exists = (indexes.indexes || []).some(
      (item) => item.name === indexName
    );

    if (!exists) {
      await pc.indexes.create({
        name: indexName,
        dimension: Number(
          process.env.PINECONE_INDEX_DIMENSION || 768
        ),
        metric: "cosine",
        spec: {
          serverless: {
            cloud: process.env.PINECONE_CLOUD || "aws",
            region: process.env.PINECONE_REGION || "us-east-1",
          },
        },
        waitUntilReady: true,
      });

      console.log("Pinecone index created successfully!");
    } else {
      console.log("Pinecone index already exists!");
    }

    const description = await pc.indexes.describe(indexName);

    console.log("Index name:", description.name);
    console.log("Index dimension:", description.dimension);
    console.log("Pinecone test completed!");
  } catch (error) {
    console.error("Pinecone test failed:", error.message);
  }
}

testPinecone();
