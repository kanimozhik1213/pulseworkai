
const byEmployeeId = (employeeId) => ({
  employeeId: {
    $regex: `^${String(employeeId).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
    $options: "i",
  },
});

const cleanEmployee = (employee) => {
  if (!employee) return null;

  const data = employee.toObject
    ? employee.toObject()
    : { ...employee };

  // Never expose the password or internal MongoDB version.
  delete data.password;
  delete data.__v;

  return {
    ...data,

    // Preserve accountRole for frontend RBAC.
    accountRole: data.accountRole || "employee",

    skills: Array.isArray(data.skills) ? data.skills : [],

    profileImage: data.profileImage || {
      url: "",
      publicId: "",
    },
  };
};

module.exports = {
  byEmployeeId,
  cleanEmployee,
};
