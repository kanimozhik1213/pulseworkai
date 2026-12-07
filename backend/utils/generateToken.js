
const jwt = require("jsonwebtoken");

const generateToken = (employee) => {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is not configured.");
  }

  return jwt.sign(
    {
      id: employee._id.toString(),
      employeeId: employee.employeeId,
      accountRole: employee.accountRole,
    },
    process.env.JWT_SECRET,
    {
      expiresIn: "1d",
      issuer: "pulseworks-api",
      audience: "pulseworks-client",
    }
  );
};

module.exports = generateToken;
