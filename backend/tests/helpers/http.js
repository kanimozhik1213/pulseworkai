// Fake Express req / res / socket.io objects used by every test

const mockRes = () => {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
};

const mockIo = () => {
  const emit = jest.fn();
  const chain = { emit };
  chain.to = jest.fn().mockReturnValue(chain);

  return {
    to: jest.fn().mockReturnValue(chain),
    emit,
    chain,
  };
};

const mockReq = (overrides = {}) => {
  const io = overrides.io || mockIo();
  const { io: ignored, ...rest } = overrides;

  return {
    body: {},
    params: {},
    cookies: {},
    user: {
      _id: "m1",
      name: "Boss",
      employeeId: "MGR1",
      accountRole: "manager",
    },
    app: { get: jest.fn().mockReturnValue(io) },
    io,
    ...rest,
  };
};

module.exports = { mockRes, mockReq, mockIo };