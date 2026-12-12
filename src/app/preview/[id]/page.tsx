"use client";
import { useRouter } from "next/navigation";
import { useAppContext } from "@/src/context/AppContext";
import ProtectedRoute from "@/src/components/ProtectedRoute";
import { Suspense } from "react";
import { Loader } from "lucide-react";
import { useParams } from "next/navigation";
import { useEffect, useState, useMemo } from "react";
import { detectDependencies } from "@/src/utils/sandpackUtils";
import {
  SandpackLayout,
  SandpackPreview,
  SandpackProvider,
} from "@codesandbox/sandpack-react";
import SandpackErrorMonitor from "@/src/components/SandpackErrorMonitor";

type SandpackFiles = Record<string, { code: string }>;

export default function Page() {
  return (
    <ProtectedRoute>
      <Suspense fallback={<Loader />}>
        <Preview />
      </Suspense>
    </ProtectedRoute>
  );
}

function Preview() {
  const { id } = useParams<{ id: string }>();
  const { activeProject, loadingActiveProject, loadProject } = useAppContext();
  const [showErrorOverlay, setShowErrorOverlay] = useState(true);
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

  const sandpackFiles = useMemo<SandpackFiles>(() => {
    if (!activeProject?.files) return {};

    const spFiles: SandpackFiles = {};

    for (const [path, content] of Object.entries(activeProject.files)) {
      spFiles[path] = {
        code: typeof content === "string" ? content : (content.content ?? ""),
      };
    }

    return spFiles;
  }, [activeProject?.files]);

  const dependencies = useMemo(() => {
    const files: Record<string, string> = {};

    for (const [path, content] of Object.entries(activeProject?.files ?? {})) {
      files[path] =
        typeof content === "string" ? content : (content.content ?? "");
    }

    return detectDependencies(files);
  }, [activeProject?.files]);

  if (loadingActiveProject) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#09090b]">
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
          className=" text-zinc-700 px-4 py-2 text-sm hover:text-zinc-300"
        >
          Back to Dashboard
        </button>
      </div>
    );
  }

  const filePaths = Object.keys(activeProject?.files ?? {});

  const hasJavaScriptEntry = filePaths.some((path) =>
    /(^|\/)App\.(js|jsx)$/i.test(path),
  );

  const isTypeScriptProject =
    !hasJavaScriptEntry && filePaths.some((path) => /\.(ts|tsx)$/i.test(path));

  return (
    <div className="h-screen w-screen  bg-[#09090b]  overflow-hidden">
      <SandpackProvider
        template={isTypeScriptProject ? "react-ts" : "react"}
        files={sandpackFiles}
        customSetup={{ dependencies }}
        options={{
          externalResources: [
            "https://cdn.tailwindcss.com",
            "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css",
          ],
          logLevel: 0,
        }}
        style={{ height: "100%" }}
      >
        <SandpackErrorMonitor onErrorChange={setShowErrorOverlay} />
        <SandpackLayout className="h-full w-full border-none! bg-transparent!">
          <SandpackPreview
            showNavigator={false}
            showRefreshButton={false}
            showOpenInCodeSandbox={false}
            showSandpackErrorOverlay={showErrorOverlay}
            style={{ height: "100%" }}
          />
        </SandpackLayout>
      </SandpackProvider>
    </div>
  );
}
