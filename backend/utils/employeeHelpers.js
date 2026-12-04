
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

  // Never send the employee password to the frontend
  delete data.password;
  delete data.__v;

  return {
    ...data,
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
