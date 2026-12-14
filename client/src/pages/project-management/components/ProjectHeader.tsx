import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { UserPlus } from "lucide-react";
import { ProjectDetail } from "../../../types/project";
import AvatarStack from "./AvatarStack";
import MembersModal from "./MembersModal";
import { useProjectList } from "../../../hooks/useProjectList";

interface ProjectHeaderProps {
  project: ProjectDetail;
  onMembersChanged: () => void;
}

export default function ProjectHeader({ project, onMembersChanged }: ProjectHeaderProps) {
  const { name, description, member_count, members, role } = project;
  const { refetch: refreshProjects } = useProjectList();
  const [showMembers, setShowMembers] = useState(false);
  const navigate = useNavigate();
  const canInvite = role === "owner" || role === "admin";

  return (
    <div className="space-y-3">
      <nav className="text-sm text-gray-500">
        <Link to="/projects" className="hover:text-gray-900">
          Projects
        </Link>
        <span className="mx-1.5">/</span>
        <span className="text-gray-900">{name}</span>
      </nav>

      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold text-gray-900 truncate">{name}</h1>
          <p className="mt-1 text-sm text-gray-500">{description || "No description"}</p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setShowMembers(true)}
            aria-label="View members"
            className="flex items-center gap-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <AvatarStack members={members} total={member_count} />
            <span className="text-xs text-gray-500">
              {member_count} {member_count === 1 ? "member" : "members"}
            </span>
          </button>
          {canInvite && (
            <button
              type="button"
              onClick={() => setShowMembers(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-gray-700 border border-gray-200 rounded-lg hover:bg-gray-50"
            >
              <UserPlus className="w-4 h-4" />
              Invite
            </button>
          )}
        </div>
      </div>

      {showMembers && (
        <MembersModal
          projectId={project.id}
          myRole={role}
          onClose={(changed) => {
            setShowMembers(false);
            if (changed) {
              onMembersChanged();
              refreshProjects(); // role and member counts show on the Projects page too
            }
          }}
          onLeft={() => {
            refreshProjects(); // the project must leave the sidebar
            navigate("/projects");
          }}
        />
      )}
    </div>
  );
}