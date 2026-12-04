const Employee = require("../models/Employee");
const File = require("../models/File");
const cloudinary = require("../config/cloudinaryConfig");
const { byEmployeeId, cleanEmployee } = require("../utils/employeeHelpers");

const uploadToCloudinary = (buffer, options) =>
  new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream(options, (error, result) =>
        error ? reject(error) : resolve(result)
      )
      .end(buffer);
  });

// POST /api/files/profile/:employeeId  (employee profile picture)
exports.uploadProfileImage = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "Please select a file." });
    }

    if (!req.file.mimetype.startsWith("image/")) {
      return res
        .status(400)
        .json({ message: "Profile picture must be an image." });
    }

    const employee = await Employee.findOne(
      byEmployeeId(req.params.employeeId)
    );

    if (!employee) {
      return res.status(404).json({ message: "Employee not found." });
    }

    const result = await uploadToCloudinary(req.file.buffer, {
      folder: "pulseworks/profiles",
      resource_type: "image",
      transformation: [
        { width: 400, height: 400, crop: "fill", gravity: "face" },
      ],
    });

    const oldPublicId = employee.profileImage?.publicId;

    // save the Cloudinary URL in MongoDB
    employee.profileImage = {
      url: result.secure_url,
      publicId: result.public_id,
    };
    await employee.save();

    await File.deleteMany({ employee: employee._id, fileType: "profile" });
    await File.create({
      filename: result.public_id,
      originalName: req.file.originalname,
      url: result.secure_url,
      publicId: result.public_id,
      resourceType: result.resource_type,
      size: req.file.size,
      mimetype: req.file.mimetype,
      fileType: "profile",
      employee: employee._id,
      uploadedBy: employee.employeeId,
    });

    if (oldPublicId) {
      cloudinary.uploader.destroy(oldPublicId).catch(() => {});
    }

    res.json({
      message: "Profile picture uploaded successfully.",
      profileImage: employee.profileImage,
      employee: cleanEmployee(employee),
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/files/document/:employeeId  (manager uploads a report)
exports.uploadEmployeeDocument = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "Please select a file." });
    }

    const employee = await Employee.findOne(
      byEmployeeId(req.params.employeeId)
    );

    if (!employee) {
      return res.status(404).json({ message: "Employee not found." });
    }

    const result = await uploadToCloudinary(req.file.buffer, {
      folder: "pulseworks/reports",
      resource_type: "auto",
    });

    const file = await File.create({
      filename: result.public_id,
      originalName: req.file.originalname,
      url: result.secure_url,
      publicId: result.public_id,
      resourceType: result.resource_type,
      size: req.file.size,
      mimetype: req.file.mimetype,
      fileType: "document",
      employee: employee._id,
      uploadedBy: "manager",
    });

    res.status(201).json({
      message: "Report uploaded successfully.",
      file,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/files/employee/:employeeId  (reports of one employee)
exports.getEmployeeDocuments = async (req, res, next) => {
  try {
    const employee = await Employee.findOne(
      byEmployeeId(req.params.employeeId)
    );

    if (!employee) {
      return res.status(404).json({ message: "Employee not found." });
    }

    const files = await File.find({
      employee: employee._id,
      fileType: "document",
    }).sort({ createdAt: -1 });

    res.json({ files });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/files/:id
exports.deleteFile = async (req, res, next) => {
  try {
    const file = await File.findById(req.params.id);

    if (!file) {
      return res.status(404).json({ message: "File not found." });
    }

    await cloudinary.uploader
      .destroy(file.publicId, { resource_type: file.resourceType || "image" })
      .catch(() => {});

    if (file.fileType === "profile" && file.employee) {
      await Employee.findByIdAndUpdate(file.employee, {
        profileImage: { url: "", publicId: "" },
      });
    }

    await file.deleteOne();

    res.json({ message: "File deleted successfully." });
  } catch (error) {
    next(error);
  }
};