
import axios from "axios";

const api = axios.create({
  baseURL: "https://pulseworkai-final.onrender.com",
  withCredentials: true,
});

export default api;
