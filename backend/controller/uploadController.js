const File = require("../models/File");
const cloudinary = require("../config/cloudinary");

const uploadFile = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        message: "Please select a file",
      });
    }

    // Upload file to Cloudinary
    const result = await cloudinary.uploader.upload(
      `data:${req.file.mimetype};base64,${req.file.buffer.toString("base64")}`,
      {
        folder: "pulseworks/files",
        resource_type: "auto",
      },
    );

    // Store Cloudinary details in MongoDB
    const fileData = new File({
      filename: result.public_id,
      originalName: req.file.originalname,
      url: result.secure_url,
      publicId: result.public_id,
      size: req.file.size,
      mimetype: req.file.mimetype,
    });

    await fileData.save();

    res.status(201).json({
      message: "File uploaded to Cloudinary successfully",
      file: fileData,
    });
  } catch (error) {
    res.status(500).json({
      message: error.message,
    });
  }
};

module.exports = { uploadFile };