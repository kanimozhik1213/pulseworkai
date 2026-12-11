import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const mockApiGet = jest.fn();
const mockApiPost = jest.fn();
const mockApiPut = jest.fn();

jest.mock("../../src/config/api", () => ({
  __esModule: true,
  default: {
    get: (...args) => mockApiGet(...args),
    post: (...args) => mockApiPost(...args),
    put: (...args) => mockApiPut(...args),
    patch: jest.fn(),
    delete: jest.fn(),
  },
}));

const mockUseApp = jest.fn();

jest.mock("../../src/components/dashboard/AppContext", () => ({
  useApp: () => mockUseApp(),
}));

import TeamDashboard from "../../src/components/dashboard/TeamDashboard";

const taskGroup = {
  _id: "65f000000000000000000001",
  id: "65f000000000000000000001",
  name: "Frontend Team",
  members: [
    { _id: "emp1", id: "emp1", name: "Alice", employeeId: "EMP001" },
    { _id: "emp2", id: "emp2", name: "Bob", employeeId: "EMP002" },
  ],
};

describe("TeamDashboard Task Group project resolution and setup", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("shows inline create project setup for managers when no Group Project is linked yet", async () => {
    const createGroupProject = jest.fn().mockResolvedValue({
      success: true,
      project: {
        _id: "65f000000000000000000101",
        id: "65f000000000000000000101",
        name: "Frontend Team",
        type: "group",
        taskGroupId: taskGroup._id,
        members: taskGroup.members,
        milestones: [],
        teamTasks: [],
      },
    });
    const reloadGroupProjects = jest.fn().mockResolvedValue([]);

    mockUseApp.mockReturnValue({
      employees: taskGroup.members,
      role: "manager",
      me: { _id: "mgr1", id: "mgr1", name: "Manager" },
      createGroupProject,
      linkGroupProject: jest.fn(),
      reloadGroupProjects,
    });

    mockApiGet.mockImplementation((url) => {
      if (url === "/projects") {
        return Promise.resolve({ data: { projects: [] } });
      }
      if (url === "/projects/65f000000000000000000101") {
        return Promise.resolve({
          data: {
            project: {
              _id: "65f000000000000000000101",
              id: "65f000000000000000000101",
              name: "Frontend Team",
              type: "group",
              taskGroupId: taskGroup._id,
              members: taskGroup.members,
              milestones: [],
              teamTasks: [],
            },
          },
        });
      }
      if (url.startsWith("/project-reports/")) {
        return Promise.resolve({ data: { reports: [] } });
      }
      return Promise.resolve({ data: {} });
    });

    render(<TeamDashboard group={taskGroup} onBack={jest.fn()} />);

    expect(
      await screen.findByText("Link or Create a Group Project")
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/No Group Project is linked to this Task Group yet/i)
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Create & Open Project/i })
    );

    await waitFor(() => {
      expect(createGroupProject).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Frontend Team",
          type: "group",
          taskGroupId: taskGroup._id,
          memberIds: ["emp1", "emp2"],
        })
      );
    });

    expect(
      await screen.findByText("Project Workspace")
    ).toBeInTheDocument();
    expect(reloadGroupProjects).toHaveBeenCalled();
  });

  it("allows managers to link an existing unlinked Group Project when multiple exist", async () => {
    const unlinked1 = {
      _id: "65f000000000000000000201",
      name: "Portal V1",
      type: "group",
      taskGroupId: null,
      members: taskGroup.members,
    };
    const unlinked2 = {
      _id: "65f000000000000000000202",
      name: "Portal V2",
      type: "group",
      taskGroupId: null,
      members: taskGroup.members,
    };

    const linkGroupProject = jest.fn().mockResolvedValue({
      success: true,
      project: { ...unlinked1, taskGroupId: taskGroup._id },
    });

    mockUseApp.mockReturnValue({
      employees: taskGroup.members,
      role: "manager",
      me: { _id: "mgr1", id: "mgr1", name: "Manager" },
      createGroupProject: jest.fn(),
      linkGroupProject,
      reloadGroupProjects: jest.fn(),
    });

    mockApiGet.mockImplementation((url) => {
      if (url === "/projects") {
        return Promise.resolve({ data: { projects: [unlinked1, unlinked2] } });
      }
      if (url === `/projects/${unlinked1._id}`) {
        return Promise.resolve({
          data: {
            project: {
              ...unlinked1,
              taskGroupId: taskGroup._id,
              milestones: [],
              teamTasks: [],
            },
          },
        });
      }
      if (url.startsWith("/project-reports/")) {
        return Promise.resolve({ data: { reports: [] } });
      }
      return Promise.resolve({ data: {} });
    });

    render(<TeamDashboard group={taskGroup} onBack={jest.fn()} />);

    expect(
      await screen.findByText("Link Existing Project")
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Link Selected Project/i })
    );

    await waitFor(() => {
      expect(linkGroupProject).toHaveBeenCalledWith(
        unlinked1._id,
        taskGroup._id
      );
    });

    expect(
      await screen.findByText("Project Workspace")
    ).toBeInTheDocument();
  });

  it("shows a clean non-error waiting state to employees when no project is linked", async () => {
    mockUseApp.mockReturnValue({
      employees: taskGroup.members,
      role: "employee",
      me: { _id: "emp1", id: "emp1", name: "Alice" },
    });

    mockApiGet.mockResolvedValue({ data: { projects: [] } });

    render(<TeamDashboard group={taskGroup} onBack={jest.fn()} />);

    expect(
      await screen.findByText("No Group Project Linked Yet")
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Create a Group Project in Group Projects first/i)
    ).not.toBeInTheDocument();
  });

  it("auto-resolves a single legacy unlinked Group Project with matching members", async () => {
    const legacyProject = {
      _id: "65f000000000000000000301",
      name: "Different Project Name",
      type: "group",
      taskGroupId: null,
      members: taskGroup.members,
      milestones: [],
      teamTasks: [
        {
          _id: "task1",
          title: "Build dashboard",
          status: "todo",
          priority: "high",
          assignedTo: [taskGroup.members[0]],
        },
      ],
    };

    mockUseApp.mockReturnValue({
      employees: taskGroup.members,
      role: "employee",
      me: { _id: "emp1", id: "emp1", name: "Alice" },
    });

    mockApiGet.mockImplementation((url) => {
      if (url === "/projects") {
        return Promise.resolve({ data: { projects: [legacyProject] } });
      }
      if (url === `/projects/${legacyProject._id}`) {
        return Promise.resolve({ data: { project: legacyProject } });
      }
      if (url.startsWith("/project-reports/")) {
        return Promise.resolve({ data: { reports: [] } });
      }
      return Promise.resolve({ data: {} });
    });

    render(<TeamDashboard group={taskGroup} onBack={jest.fn()} />);

    expect(await screen.findByText("Build dashboard")).toBeInTheDocument();
    expect(screen.getByText("Project Workspace")).toBeInTheDocument();
  });
});
