import React, { useState } from "react";
import { useLocation, Link } from "react-router-dom";
import { Bell, Search, ChevronRight } from "lucide-react";
import { useAuth } from "../../context/AuthContext";

const PAGE_TITLES = {
  "/dashboard":              "Dashboard",
  "/profile":                "Profile",
  "/":                       "Home",
  "/resume/upload":          "Resume Analysis",
  "/resume/dashboard":       "Analysis Results",
  "/resume/recommendations": "Recommendations",
  "/resume/simulation":      "Score Simulation",
  "/interview":              "AI Interview",
  "/interview/session":      "Interview Session",
  "/interview/report":       "Interview Report",
  "/assessment":             "Assessment",
  "/assessment/take":        "Take Assessment",
  "/assessment/results":     "Assessment Results",
  "/settings":               "Settings",
  "/help":                   "Help & Support",
};

export default function TopBar() {
  const location  = useLocation();
  const { user }  = useAuth();
  const [search, setSearch] = useState("");

  const title = PAGE_TITLES[location.pathname] || "Pathfinder";
  const initials = user?.full_name
    ? user.full_name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)
    : "U";

  return (
    <header className="app-topbar">
      {/* Page title */}
      <div style={{ flex: 1 }}>
        <h1 style={{
          fontFamily: "var(--font-heading)",
          fontSize: 17,
          fontWeight: 600,
          color: "var(--text-primary)",
        }}>
          {title}
        </h1>
      </div>

      {/* Search */}
      <div style={{
        position: "relative",
        width: 240,
        flexShrink: 0,
      }}>
        <Search
          size={15}
          style={{
            position: "absolute",
            left: 10,
            top: "50%",
            transform: "translateY(-50%)",
            color: "var(--text-muted)",
            pointerEvents: "none",
          }}
        />
        <input
          type="text"
          placeholder="Search…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pf-input"
          style={{ paddingLeft: 32, fontSize: 13, height: 36 }}
        />
      </div>

      {/* Notification bell */}
      <button style={{
        background: "none",
        border: "none",
        cursor: "pointer",
        padding: "6px",
        borderRadius: "var(--radius-md)",
        color: "var(--text-secondary)",
        position: "relative",
        display: "flex",
        alignItems: "center",
        transition: "var(--transition-base)",
      }}
        onMouseEnter={(e) => e.currentTarget.style.background = "var(--bg-hover)"}
        onMouseLeave={(e) => e.currentTarget.style.background = "none"}
      >
        <Bell size={18} />
        {/* Unread dot */}
        <span style={{
          position: "absolute",
          top: 5, right: 5,
          width: 7, height: 7,
          background: "var(--color-primary)",
          borderRadius: "50%",
          border: "2px solid var(--bg-surface)",
        }} />
      </button>

      {/* Avatar */}
      <Link to="/profile" style={{ textDecoration: "none" }}>
        <div style={{
          width: 34, height: 34,
          background: "var(--color-primary)",
          borderRadius: "50%",
          display: "flex", alignItems: "center", justifyContent: "center",
          color: "#fff",
          fontFamily: "var(--font-heading)",
          fontWeight: 700,
          fontSize: 13,
          cursor: "pointer",
          transition: "var(--transition-base)",
        }}>
          {initials}
        </div>
      </Link>
    </header>
  );
}
