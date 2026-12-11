const Employee = require("../models/Employee");
const File = require("../models/file");
const cloudinary = require("../config/cloudinaryConfig");
const logger = require("../config/logger");
const { byEmployeeId, cleanEmployee } = require("../utils/employeeHelpers");

const uploadToCloudinary = (buffer, options) =>
  new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream(options, (error, result) =>
        error ? reject(error) : resolve(result)
      )
      .end(buffer);
  });

// Check whether the logged-in user can access this employee.
const canAccessEmployee = (req, employee) =>
  String(req.user?.accountRole || "").toLowerCase() === "manager" ||
  String(req.user?.employeeId || "").toLowerCase() ===
    String(employee?.employeeId || "").toLowerCase();

// PROFILE IMAGE UPLOAD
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

    if (!canAccessEmployee(req, employee)) {
      return res
        .status(403)
        .json({ message: "You cannot update this employee's profile." });
    }

    const result = await uploadToCloudinary(req.file.buffer, {
      folder: "pulseworks/profiles",
      resource_type: "image",
      transformation: [
        { width: 400, height: 400, crop: "fill", gravity: "face" },
      ],
    });

    const oldPublicId = employee.profileImage?.publicId;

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
      uploadedBy: req.user.employeeId,
    });

    if (oldPublicId) {
      cloudinary.uploader.destroy(oldPublicId).catch(() => {});
    }

    logger.info("Profile image uploaded", {
      type: "audit",
      action: "profile_upload",
      employeeId: employee.employeeId,
      publicId: result.public_id,
      by: req.user.employeeId,
    });

    res.status(200).json({
      message: "Profile picture uploaded successfully.",
      profileImage: employee.profileImage,
      employee: cleanEmployee(employee),
    });
  } catch (error) {
    next(error);
  }
};

// MANAGER UPLOADS EMPLOYEE REPORT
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
      uploadedBy: req.user.employeeId,
    });

    logger.info("Report uploaded", {
      type: "audit",
      action: "report_upload",
      employeeId: employee.employeeId,
      file: req.file.originalname,
      by: req.user.employeeId,
    });

    res.status(201).json({
      message: "Report uploaded successfully.",
      file,
    });
  } catch (error) {
    next(error);
  }
};

// GET EMPLOYEE REPORTS
exports.getEmployeeDocuments = async (req, res, next) => {
  try {
    const employee = await Employee.findOne(
      byEmployeeId(req.params.employeeId)
    );

    if (!employee) {
      return res.status(404).json({ message: "Employee not found." });
    }

    if (!canAccessEmployee(req, employee)) {
      return res
        .status(403)
        .json({ message: "You cannot access another employee's reports." });
    }

    const files = await File.find({
      employee: employee._id,
      fileType: "document",
    })
      .sort({ createdAt: -1 })
      .select("-__v");

    res.status(200).json({ success: true, files });
  } catch (error) {
    next(error);
  }
};

// DELETE FILE - MANAGER ONLY
exports.deleteFile = async (req, res, next) => {
  try {
    const file = await File.findById(req.params.id);

    if (!file) {
      return res.status(404).json({ message: "File not found." });
    }

    await cloudinary.uploader
      .destroy(file.publicId, {
        resource_type: file.resourceType || "image",
      })
      .catch((error) => {
        logger.error("Cloudinary delete error", { message: error.message });
      });

    if (file.fileType === "profile" && file.employee) {
      await Employee.findByIdAndUpdate(file.employee, {
        profileImage: { url: "", publicId: "" },
      });
    }

    await file.deleteOne();

    logger.info("File deleted", {
      type: "audit",
      action: "file_delete",
      fileId: String(file._id),
      by: req.user.employeeId,
    });

    res.status(200).json({
      success: true,
      message: "File deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
};