
import { useCallback, useEffect, useState } from "react";
import api from "../../config/api";
import { useApp } from "./AppContext";

const fmt = (project) =>
  project ? { ...project, id: project.id || project._id } : null;

const errorText = (error, fallback) =>
  error.response?.data?.message ||
  (error.request
    ? "Cannot reach the server. Check that the backend is running."
    : fallback);

export default function useProjects() {
  const { role, socket } = useApp();

  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const upsert = useCallback((incoming) => {
    const project = fmt(incoming);

    if (!project?.id) return;

    setProjects((previous) =>
      previous.some((item) => item.id === project.id)
        ? previous.map((item) =>
            item.id === project.id ? project : item
          )
        : [project, ...previous]
    );
  }, []);

  const load = useCallback(
    async (silent = false) => {
      if (!role) {
        setProjects([]);
        setLoading(false);
        setError("");
        return;
      }

      if (!silent) {
        setLoading(true);
      }

      try {
        const response = await api.get("/projects");

        setProjects(
          (response.data.projects || [])
            .map(fmt)
            .filter(Boolean)
        );

        setError("");
      } catch (err) {
        setError(errorText(err, "Unable to load projects."));
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [role]
  );

  useEffect(() => {
    const initialLoad = setTimeout(() => {
      void load();
    }, 0);

    return () => clearTimeout(initialLoad);
  }, [load]);

  /* Fallback refresh if a socket event is missed */
  useEffect(() => {
    if (!role) return undefined;

    const tick = () => {
      if (!document.hidden) {
        void load(true);
      }
    };

    const id = setInterval(tick, 8000);

    return () => clearInterval(id);
  }, [role, load]);

  /* Live socket updates */
  useEffect(() => {
    if (!socket) return undefined;

    const remove = (payload) => {
      const id = String(payload?.id || "");

      if (id) {
        setProjects((previous) =>
          previous.filter((p) => p.id !== id)
        );
      }
    };

    const onConnect = () => {
      void load(true);
    };

    socket.on("project:created", upsert);
    socket.on("project:updated", upsert);
    socket.on("project:deleted", remove);
    socket.on("connect", onConnect);

    return () => {
      socket.off("project:created", upsert);
      socket.off("project:updated", upsert);
      socket.off("project:deleted", remove);
      socket.off("connect", onConnect);
    };
  }, [socket, upsert, load]);

  const run = async (job, fallback) => {
    try {
      const response = await job();

      if (response.data.project) {
        upsert(response.data.project);
      }

      return {
        success: true,
        project: response.data.project,
        message: response.data.message,
      };
    } catch (err) {
      return {
        success: false,
        message: errorText(err, fallback),
      };
    }
  };

  const createProject = (data) =>
    run(
      () => api.post("/projects", data),
      "Unable to create project."
    );

  const updateProject = (id, data) =>
    run(
      () => api.put(`/projects/${id}`, data),
      "Unable to update project."
    );

  const deleteProject = async (id) => {
    try {
      await api.delete(`/projects/${id}`);

      setProjects((previous) =>
        previous.filter((p) => p.id !== id)
      );

      return { success: true };
    } catch (err) {
      return {
        success: false,
        message: errorText(err, "Unable to delete project."),
      };
    }
  };

  const addMilestone = (id, text) =>
    run(
      () => api.post(`/projects/${id}/milestones`, { text }),
      "Unable to add milestone."
    );

  const removeMilestone = (id, milestoneId) =>
    run(
      () => api.delete(`/projects/${id}/milestones/${milestoneId}`),
      "Unable to remove milestone."
    );

  const toggleMilestone = (id, milestoneId) =>
    run(
      () => api.patch(`/projects/${id}/milestones/${milestoneId}`),
      "Unable to update milestone."
    );

  const setStatus = (id, status) =>
    run(
      () => api.patch(`/projects/${id}/status`, { status }),
      "Unable to update project status."
    );

  return {
    projects,
    loading,
    error,
    reload: load,
    createProject,
    updateProject,
    deleteProject,
    addMilestone,
    removeMilestone,
    toggleMilestone,
    setStatus,
  };
}
