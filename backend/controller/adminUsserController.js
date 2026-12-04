const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const User = require("../models/User");

// Reusable safe response
const safeUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  isActive: user.isActive,
  profileImage: user.profileImage,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

// Validate MongoDB ObjectId
const validateUserId = (id) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    const error = new Error("Invalid user ID.");
    error.statusCode = 400;
    throw error;
  }
};

// GET /api/admin/users
// Get all users
const getAllUsers = async (req, res, next) => {
  try {
    let page = Math.max(1, parseInt(req.query.page, 10) || 1);
    let limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));

    const search = (req.query.search || "").trim();
    const { role, status } = req.query;

    const filter = {};

    if (search) {
      const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      const searchRegex = new RegExp(escapedSearch, "i");

      filter.$or = [{ name: searchRegex }, { email: searchRegex }];
    }

    if (role) {
      if (!["user", "admin"].includes(role)) {
        const error = new Error("Invalid role filter.");
        error.statusCode = 400;
        throw error;
      }

      filter.role = role;
    }

    if (status === "active") {
      filter.isActive = true;
    } else if (status === "inactive") {
      filter.isActive = false;
    } else if (status && status !== "all") {
      const error = new Error("Invalid status filter.");
      error.statusCode = 400;
      throw error;
    }

    const totalUsers = await User.countDocuments(filter);

    const users = await User.find(filter)
      .select("-password")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();

    res.status(200).json({
      success: true,
      users,
      pagination: {
        currentPage: page,
        totalPages: Math.ceil(totalUsers / limit),
        totalUsers,
        limit,
      },
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/admin/users/:id
// Get user by ID
const getUserById = async (req, res, next) => {
  try {
    validateUserId(req.params.id);

    const user = await User.findById(req.params.id).select("-password");

    if (!user) {
      const error = new Error("User not found.");
      error.statusCode = 404;
      throw error;
    }

    res.status(200).json({
      success: true,
      user: safeUser(user),
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/admin/users
// Create a new user
const createUser = async (req, res, next) => {
  try {
    const { name, email, password, role } = req.body;

    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string" ||
      !name.trim() ||
      !email.trim() ||
      !password
    ) {
      const error = new Error("Name, email and password are required.");
      error.statusCode = 400;
      throw error;
    }

    const normalizedEmail = email.trim().toLowerCase();

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(normalizedEmail)) {
      const error = new Error("Please provide a valid email.");
      error.statusCode = 400;
      throw error;
    }

    if (name.trim().length < 2 || name.trim().length > 50) {
      const error = new Error("Name must contain between 2 and 50 characters.");
      error.statusCode = 400;
      throw error;
    }

    if (password.length < 8) {
      const error = new Error("Password must contain at least 8 characters.");
      error.statusCode = 400;
      throw error;
    }

    if (role && !["user", "admin"].includes(role)) {
      const error = new Error("Invalid user role.");
      error.statusCode = 400;
      throw error;
    }

    const existingUser = await User.findOne({
      email: normalizedEmail,
    });

    if (existingUser) {
      const error = new Error("Email already exists.");
      error.statusCode = 409;
      throw error;
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: role || "user",
      isActive: true,
    });

    res.status(201).json({
      success: true,
      message: "User created successfully.",
      user: safeUser(user),
    });
  } catch (error) {
    if (error.code === 11000) {
      error.statusCode = 409;
      error.message = "Email already exists.";
    }

    next(error);
  }
};

// PUT /api/admin/users/:id
// Update user
const updateUser = async (req, res, next) => {
  try {
    validateUserId(req.params.id);

    const user = await User.findById(req.params.id);

    if (!user) {
      const error = new Error("User not found.");
      error.statusCode = 404;
      throw error;
    }

    const { name, email, password, role } = req.body;

    if (name !== undefined) {
      if (
        typeof name !== "string" ||
        name.trim().length < 2 ||
        name.trim().length > 50
      ) {
        const error = new Error("Invalid name.");
        error.statusCode = 400;
        throw error;
      }

      user.name = name.trim();
    }

    if (email !== undefined) {
      if (typeof email !== "string") {
        const error = new Error("Invalid email.");
        error.statusCode = 400;
        throw error;
      }

      const normalizedEmail = email.trim().toLowerCase();
      const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

      if (!emailPattern.test(normalizedEmail)) {
        const error = new Error("Please provide a valid email.");
        error.statusCode = 400;
        throw error;
      }

      const existingUser = await User.findOne({
        email: normalizedEmail,
        _id: { $ne: user._id },
      });

      if (existingUser) {
        const error = new Error("Email already exists.");
        error.statusCode = 409;
        throw error;
      }

      user.email = normalizedEmail;
    }

    if (password !== undefined && password !== "") {
      if (typeof password !== "string" || password.length < 8) {
        const error = new Error("Password must contain at least 8 characters.");
        error.statusCode = 400;
        throw error;
      }

      user.password = await bcrypt.hash(password, 12);
    }

    if (role !== undefined) {
      if (!["user", "admin"].includes(role)) {
        const error = new Error("Invalid role.");
        error.statusCode = 400;
        throw error;
      }

      const isSelf = user._id.toString() === req.user._id.toString();

      if (isSelf && role !== "admin") {
        const error = new Error("You cannot remove your own admin role.");
        error.statusCode = 400;
        throw error;
      }

      if (user.role === "admin" && role === "user" && user.isActive) {
        const activeAdmins = await User.countDocuments({
          role: "admin",
          isActive: true,
        });

        if (activeAdmins <= 1) {
          const error = new Error(
            "Cannot demote the last active administrator.",
          );
          error.statusCode = 400;
          throw error;
        }
      }

      user.role = role;
    }

    await user.save();

    res.status(200).json({
      success: true,
      message: "User updated successfully.",
      user: safeUser(user),
    });
  } catch (error) {
    if (error.code === 11000) {
      error.statusCode = 409;
      error.message = "Email already exists.";
    }

    next(error);
  }
};

// DELETE /api/admin/users/:id
// Delete user
const deleteUser = async (req, res, next) => {
  try {
    validateUserId(req.params.id);

    const user = await User.findById(req.params.id);

    if (!user) {
      const error = new Error("User not found.");
      error.statusCode = 404;
      throw error;
    }

    const isSelf = user._id.toString() === req.user._id.toString();

    if (isSelf) {
      const error = new Error(
        "You cannot delete your own account from user management.",
      );
      error.statusCode = 400;
      throw error;
    }

    if (user.role === "admin" && user.isActive) {
      const activeAdmins = await User.countDocuments({
        role: "admin",
        isActive: true,
      });

      if (activeAdmins <= 1) {
        const error = new Error("Cannot delete the last active administrator.");
        error.statusCode = 400;
        throw error;
      }
    }

    await user.deleteOne();

    res.status(200).json({
      success: true,
      message: "User deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/admin/users/:id/status
// Activate or deactivate user
const updateUserStatus = async (req, res, next) => {
  try {
    validateUserId(req.params.id);

    const { isActive } = req.body;

    if (typeof isActive !== "boolean") {
      const error = new Error("isActive must be true or false.");
      error.statusCode = 400;
      throw error;
    }

    const user = await User.findById(req.params.id);

    if (!user) {
      const error = new Error("User not found.");
      error.statusCode = 404;
      throw error;
    }

    const isSelf = user._id.toString() === req.user._id.toString();

    if (isSelf && !isActive) {
      const error = new Error("You cannot deactivate your own account.");
      error.statusCode = 400;
      throw error;
    }

    if (user.role === "admin" && user.isActive && !isActive) {
      const activeAdmins = await User.countDocuments({
        role: "admin",
        isActive: true,
      });

      if (activeAdmins <= 1) {
        const error = new Error(
          "Cannot deactivate the last active administrator.",
        );
        error.statusCode = 400;
        throw error;
      }
    }

    user.isActive = isActive;
    await user.save();

    res.status(200).json({
      success: true,
      message: isActive
        ? "User activated successfully."
        : "User deactivated successfully.",
      user: safeUser(user),
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAllUsers,
  getUserById,
  createUser,
  updateUser,
  deleteUser,
  updateUserStatus,
};