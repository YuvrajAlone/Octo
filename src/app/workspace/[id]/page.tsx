"use client";
import { useRouter } from "next/navigation";
import { useAppContext } from "@/src/context/AppContext";
import { useParams } from "next/navigation";
import { Loader } from "lucide-react";
import WorkspaceHeader from "@/src/components/WorkspaceHeader";
import { useEffect, useState } from "react";
import { Suspense } from "react";
import ProtectedRoute from "@/src/components/ProtectedRoute";
import { exportProjectZip } from "@/src/utils/exportProject";
import ChatPanel from "@/src/components/ChatPanel";
import FileExplorer from "@/src/components/FileExplorer";
import PreviewPanel from "@/src/components/PreviewPanel";
import AgentProgressDashboard from "@/src/components/AgentProgressDashboard";

export default function Page() {
  return (
    <ProtectedRoute>
      <Suspense fallback={<Loader />}>
        <Workspace />
      </Suspense>
    </ProtectedRoute>
  );
}

function Workspace() {
  const { id } = useParams<{ id: string }>();
  const {
    activeProject,
    loadingActiveProject,
    activeFile,
    setActiveFile,
    showCode,
    setShowCode,
    loadProject,
    chatLoading,
    handleChat,
  } = useAppContext();
  const [leftTab, setLeftTab] = useState("chat");
  const [projectNotFound, setProjectNotFound] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (!id) return;

    let cancelled = false;

    setProjectNotFound(false);

    loadProject(id).then((loaded) => {
      if (!cancelled && !loaded) {
        setProjectNotFound(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [id, loadProject]);

  const handleOpenPreview = () => {
    if (!id) return;
    window.open(`/preview/${id}`, "_blank");
  };

  const handleDownload = () => {
    if (!activeProject) return;
    exportProjectZip(activeProject);
  };

  if (loadingActiveProject) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader className="animate-spin [animation-duration:2s]" />
      </div>
    );
  }

  if (projectNotFound || !activeProject) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#09090b] text-zinc-300">
        <h1 className="text-xl font-semibold">
          Project not found <span className="text-red-500">!</span>
        </h1>

        <p className="text-sm text-zinc-500">
          This project doesn't exist or you don't have access to it.
        </p>

        <button
          onClick={() => router.push("/")}
          className=" text-zinc-700 px-4 py-2 text-sm hover:text-zinc-300 cursor-pointer"
        >
          Back to Dashboard
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden">
      <WorkspaceHeader
        projectName={activeProject.name}
        showCode={showCode}
        onToggleShowCode={() => setShowCode(!showCode)}
        onOpenPreview={handleOpenPreview}
        onDownload={handleDownload}
        LeftTab={() =>
          setLeftTab((prev) => (prev === "files" ? "chat" : "files"))
        }
        setActiveFile={setActiveFile}
        appFile={activeProject.files["/App.js"] ? "/App.js" : "/App.ts"}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Sidebar */}
        <div className="w-87.5 shrink-0 flex flex-col min-h-0 ">
          {/* Sidebar Tabs */}
          <div className="flex border-r border-zinc-800 ">
            <button
              onClick={() => setLeftTab("chat")}
              className={`flex-1 flex items-center justify-center gap-1 py-2.5 text-xs font-medium cursor-pointer ${leftTab === "chat" ? "text-zinc-300 border-b-2 border-zinc-500" : "text-zinc-700 hover:text-zinc-300"}`}
            >
              Chat
            </button>

            <button
              onClick={() => setLeftTab("files")}
              className={`flex-1 flex items-center justify-center gap-1 py-2.5 text-xs font-medium cursor-pointer ${leftTab === "files" ? "text-zinc-300 border-b-2 border-zinc-500" : "text-zinc-700 hover:text-zinc-300"}`}
            >
              Files
            </button>
          </div>

          {/* Sidebar Content */}
          <div className="min-h-0 flex-1 overflow-hidden border-r border-zinc-800">
            {leftTab === "chat" ? (
              <ChatPanel
                messages={activeProject.messages ?? []}
                onSend={handleChat}
                loading={chatLoading}
              />
            ) : (
              <FileExplorer
                files={activeProject.files}
                activeFile={activeFile}
                onFileSelect={(path: string) => {
                  setActiveFile(path);
                  setShowCode(true);
                }}
              />
            )}
          </div>
        </div>

        {/* Preview / Code Area */}
        <div className="min-h-0 min-w-0 w-full flex-1 overflow-hidden">
          {activeProject.status === "pending" ||
          activeProject.status === "generating" ||
          activeProject.status === "failed" ? (
            <AgentProgressDashboard project={activeProject} />
          ) : (
            <PreviewPanel
              project={activeProject}
              activeFile={activeFile}
              showCode={showCode}
            />
          )}
        </div>
      </div>
    </div>
  );
}
