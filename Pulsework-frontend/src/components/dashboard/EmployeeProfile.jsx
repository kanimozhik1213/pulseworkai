import { useState } from "react";
import { Camera, Upload, User } from "lucide-react";

import { useApp } from "./AppContext";

export default function EmployeeProfile() {
  const { me, uploadProfileImage } = useApp();

  const [selectedFile, setSelectedFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Select profile picture
  const handleFileChange = (e) => {
    const file = e.target.files?.[0];

    setError("");
    setSuccess("");

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("Please select a valid image.");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setError("Image size must be less than 10 MB.");
      return;
    }

    setSelectedFile(file);
    setPreview(URL.createObjectURL(file));
  };

  // Upload profile picture to Cloudinary
  const handleUpload = async () => {
    if (!me) {
      setError("Employee information not found.");
      return;
    }

    if (!selectedFile) {
      setError("Please select a profile picture first.");
      return;
    }

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const result = await uploadProfileImage(
        me.employeeId,
        selectedFile
      );

      if (!result.success) {
        setError(result.message);
        return;
      }

      setSuccess("Profile picture uploaded successfully!");

      setSelectedFile(null);
      setPreview("");
    } catch (err) {
      setError("Something went wrong while uploading.");
    } finally {
      setLoading(false);
    }
  };

  if (!me) {
    return (
      <div className="d-panel p-6 text-center text-white">
        Employee profile not found.
      </div>
    );
  }

  const profileImage =
    preview || me.profileImage?.url || "";

  return (
    <div className="d-panel mx-auto max-w-xl p-6 text-white">

      <div className="mb-6">
        <h2 className="serif text-2xl font-semibold">
          My Profile
        </h2>

        <p className="d-muted mt-1 text-sm">
          View your details and update your profile picture.
        </p>
      </div>

      {/* PROFILE IMAGE */}

      <div className="flex flex-col items-center">

        <div className="relative">

          {profileImage ? (
            <img
              src={profileImage}
              alt="Employee profile"
              className="h-32 w-32 rounded-full border-4 border-[#a8386a] object-cover"
            />
          ) : (
            <div className="flex h-32 w-32 items-center justify-center rounded-full border-4 border-[#a8386a] bg-[#32121f]">
              <User size={55} className="text-[#d98aab]" />
            </div>
          )}

          <div className="absolute bottom-1 right-1 rounded-full bg-purple-600 p-2">
            <Camera size={18} />
          </div>

        </div>

        <h3 className="serif mt-4 text-xl font-semibold">
          {me.name}
        </h3>

        <p className="text-sm text-[#d98aab]">
          {me.employeeId}
        </p>

        <p className="d-muted mt-1 text-sm">
          {me.role}
        </p>

      </div>

      {/* EMPLOYEE DETAILS */}

      <div className="mt-7 space-y-3">

        <div className="rounded-xl bg-white/5 p-4">
          <p className="d-muted text-xs">Employee Name</p>
          <p className="mt-1 font-medium">{me.name}</p>
        </div>

        <div className="rounded-xl bg-white/5 p-4">
          <p className="d-muted text-xs">Employee ID</p>
          <p className="mt-1 font-medium">{me.employeeId}</p>
        </div>

        <div className="rounded-xl bg-white/5 p-4">
          <p className="d-muted text-xs">Role</p>
          <p className="mt-1 font-medium">{me.role}</p>
        </div>

        <div className="rounded-xl bg-white/5 p-4">
          <p className="d-muted text-xs">Skills</p>

          <div className="mt-2 flex flex-wrap gap-2">
            {me.skills?.length ? (
              me.skills.map((skill) => (
                <span className="d-tag" key={skill}>
                  {skill}
                </span>
              ))
            ) : (
              <span className="d-muted text-sm">
                No skills added.
              </span>
            )}
          </div>
        </div>

      </div>

      {/* SELECT IMAGE */}

      <div className="mt-7">

        <label className="d-label mb-2 block">
          Upload Profile Picture
        </label>

        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={handleFileChange}
          className="w-full rounded-xl border border-[#a8386a]/50 bg-white/5 p-3 text-sm text-white file:mr-3 file:rounded-lg file:border-0 file:bg-purple-600 file:px-4 file:py-2 file:font-semibold file:text-white"
        />

        <p className="d-muted mt-2 text-xs">
          PNG, JPG or WEBP. Maximum size: 10 MB.
        </p>

      </div>

      {/* ERROR MESSAGE */}

      {error && (
        <p className="mt-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-400">
          {error}
        </p>
      )}

      {/* SUCCESS MESSAGE */}

      {success && (
        <p className="mt-4 rounded-lg bg-green-500/10 p-3 text-sm text-green-400">
          {success}
        </p>
      )}

      {/* UPLOAD BUTTON */}

      <button
        type="button"
        onClick={handleUpload}
        disabled={!selectedFile || loading}
        className="d-btn mt-5 w-full justify-center disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Upload size={18} />

        {loading
          ? "Uploading..."
          : "Upload Profile Picture"}
      </button>

    </div>
  );
}