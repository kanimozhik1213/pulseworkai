import axios from "axios";

const api = axios.create({
  baseURL: "https://pulseworkai-final.onrender.com/api",
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

export default api;