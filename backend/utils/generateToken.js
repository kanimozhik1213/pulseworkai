
const jwt = require("jsonwebtoken");

const generateToken = (employee) => {
  return jwt.sign(
    {
      id: employee._id.toString(),
      employeeId: employee.employeeId,
      role: employee.accountRole,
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
