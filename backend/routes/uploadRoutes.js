const express = require("express");
const router = express.Router();
const { Readable } = require("stream");

const upload = require("../middleware/uploadMiddleware");
const cloudinary = require("../config/cloudinaryConfig");

// Upload file to Cloudinary
const uploadToCloudinary = (buffer, options) => {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      options,
      (error, result) => {
        if (error) {
          return reject(error);
        }

        resolve(result);
      },
    );

    Readable.from(buffer).pipe(stream);
  });
};

router.post("/", upload.single("file"), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        message: "Please select a file",
      });
    }

    const result = await uploadToCloudinary(req.file.buffer, {
      resource_type: "auto",
      folder: "pulseworks-uploads",
    });

    res.status(200).json({
      message: "File uploaded successfully to Cloudinary",

      file: {
        originalname: req.file.originalname,
        url: result.secure_url,
        public_id: result.public_id,
        resource_type: result.resource_type,
      },
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;