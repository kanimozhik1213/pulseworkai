
const jwt = require("jsonwebtoken");

const generateToken = (employee) => {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is missing.");
  }

  return jwt.sign(
    {
      id: employee._id.toString(),
      employeeId: employee.employeeId,
      role: employee.accountRole || "employee",
    },
    process.env.JWT_SECRET,
    {
      expiresIn: "7d",
      issuer: "pulseworks-api",
      audience: "pulseworks-client",
    }
  );
};

module.exports = generateToken;
